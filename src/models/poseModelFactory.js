/**
 * Pose Model Factory - Abstraction layer for different pose detection models
 * Extensible factory that supports any registered model
 */

import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import * as tf from '@tensorflow/tfjs';
import { BlazePoseWorkerManager } from '../workers/workerManager';
import { 
  getModelConfig, 
  getModelMetadata as getModelMetadataFromRegistry,
  getModelClass,
  isModelRegistered,
  getRegisteredModelTypes,
  registerModel
} from '../config/poseConfig';

/**
 * Base class for pose detection models
 * Extend this class to create custom model implementations
 */
export class BasePoseModel {
  constructor(config) {
    this.config = config;
    this.model = null;
    this.isLoaded = false;
  }

  async load() {
    throw new Error('load() must be implemented by subclass');
  }

  async detect(video, timestamp) {
    throw new Error('detect() must be implemented by subclass');
  }

  dispose() {
  }
}

/**
 * BlazePose model implementation (MediaPipe) - Main thread version
 */
export class BlazePoseModel extends BasePoseModel {
  async load() {
    try {
      const vision = await FilesetResolver.forVisionTasks(this.config.wasmPath);
      const poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: this.config.modelAssetPath,
          delegate: this.config.delegate,
        },
        runningMode: this.config.runningMode,
        numPoses: this.config.numPoses,
        minPoseDetectionConfidence: this.config.minPoseDetectionConfidence,
        minPosePresenceConfidence: this.config.minPosePresenceConfidence,
        minTrackingConfidence: this.config.minTrackingConfidence,
      });

      this.model = poseLandmarker;
      this.isLoaded = true;
      return true;
    } catch (error) {
      console.error('Error loading BlazePose model:', error);
      throw error;
    }
  }

  async detect(video, timestamp) {
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    try {
      const result = this.model.detectForVideo(video, timestamp || performance.now());
      
      if (result.landmarks && result.landmarks.length > 0) {
        // BlazePose returns landmarks in normalized coordinates (0-1)
        // Convert to our standard format
        return result.landmarks[0].map(landmark => ({
          x: landmark.x,
          y: landmark.y,
          z: landmark.z || 0,
          visibility: landmark.visibility || 1.0,
        }));
      }
      return null;
    } catch (error) {
      console.error('Error running BlazePose detection:', error);
      return null;
    }
  }
}

/**
 * BlazePose model implementation using Web Worker
 */
class BlazePoseWorkerModel extends BasePoseModel {
  constructor(config) {
    super(config);
    this.workerManager = new BlazePoseWorkerManager();
  }

  async load() {
    try {
      await this.workerManager.initialize(this.config);
      this.isLoaded = true;
      return true;
    } catch (error) {
      console.error('Error loading BlazePose worker model:', error);
      throw error;
    }
  }

  async detect(video, timestamp) {
    if (!this.isLoaded || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    try {
      return await this.workerManager.detect(video, timestamp || performance.now());
    } catch (error) {
      console.error('Error running BlazePose worker detection:', error);
      return null;
    }
  }

  dispose() {
    if (this.workerManager) {
      this.workerManager.dispose();
    }
  }
}

/**
 * MediaPipe Holistic model implementation
 * Combines pose (33), face (468), and hands (21 each) into 543 landmarks
 */
export class HolisticModel extends BasePoseModel {
  constructor(config) {
    super(config);
    this.pendingDetection = null;
    this.detectionResolve = null;
    this.detectionReject = null;
  }

  async load() {
    try {
      // Dynamically import Holistic from the public folder
      // The holistic.js file is in /models/holistic/
      const holisticPath = this.config.holisticPath || '/models/holistic';
      
      // Create a script tag to load Holistic
      // Since it's not a module, we need to load it differently
      await new Promise((resolve, reject) => {
        // Check if Holistic is already loaded
        if (window.Holistic) {
          resolve();
          return;
        }

        const script = document.createElement('script');
        script.src = `${holisticPath}/holistic.js`;
        script.onload = () => {
          // Wait a bit for the script to fully initialize
          // Sometimes global objects need a moment to be set up
          setTimeout(() => {
            // Holistic should be available on window
            if (window.Holistic) {
              resolve();
            } else {
              // Try waiting a bit more
              setTimeout(() => {
                if (window.Holistic) {
                  resolve();
                } else {
                  reject(new Error('Holistic class not found after loading script. Make sure holistic.js is in the correct location.'));
                }
              }, 100);
            }
          }, 50);
        };
        script.onerror = (error) => {
          reject(new Error(`Failed to load holistic.js from ${holisticPath}/holistic.js. Make sure the file exists.`));
        };
        document.head.appendChild(script);
      });

      // Initialize Holistic with configuration
      // The locateFile function maps file requests to the correct paths
      const holistic = new window.Holistic({
        locateFile: (file, prefix) => {
          // MediaPipe Holistic requests various files:
          // - WASM files: holistic_solution_simd_wasm_bin.wasm, holistic_solution_wasm_bin.wasm
          // - WASM loader JS: holistic_solution_simd_wasm_bin.js, holistic_solution_wasm_bin.js
          // - Packed assets: holistic_solution_packed_assets.data
          // - Packed assets loader: holistic_solution_packed_assets_loader.js
          // - Binary protobuf: holistic.binarypb
          // - TFLite models: pose_landmark_*.tflite
          
          // Log file requests for debugging (only in development)
          if (process.env.NODE_ENV === 'development') {
            console.log('[Holistic] locateFile requested:', file, 'prefix:', prefix);
          }
          
          // If file already starts with holisticPath, return as-is
          if (file.startsWith(holisticPath)) {
            return file;
          }
          
          // If file is an absolute URL (http/https), return as-is
          if (file.startsWith('http://') || file.startsWith('https://')) {
            return file;
          }
          
          // Remove any leading slashes, dots, or path separators
          let cleanFile = file.replace(/^\/+/, '').replace(/^\.\//, '').replace(/^\.\.\//, '');
          
          // Extract just the filename if there's a path
          const fileName = cleanFile.split('/').pop();
          
          // Check if file is a MediaPipe Holistic asset
          // Match files that are likely Holistic assets
          const isHolisticAsset = 
            file.includes('holistic') || 
            file.includes('wasm') || 
            file.includes('mediapipe') ||
            file.endsWith('.data') || 
            file.endsWith('.binarypb') ||
            file.endsWith('.tflite') ||
            file.endsWith('.bin') ||
            fileName.includes('holistic') ||
            fileName.includes('wasm');
          
          if (isHolisticAsset) {
            // Use the filename directly (files should be in the holistic directory root)
            const resolvedPath = `${holisticPath}/${fileName}`;
            if (process.env.NODE_ENV === 'development') {
              console.log('[Holistic] Resolved path:', resolvedPath, 'from:', file);
            }
            return resolvedPath;
          }
          
          // For other files, return as-is (might be relative paths or absolute URLs)
          return file;
        }
      });

      // Set up results callback
      holistic.onResults((results) => {
        if (this.detectionResolve) {
          // Combine all landmarks: pose (33) + face (468) + leftHand (21) + rightHand (21) = 543
          const allLandmarks = this.combineLandmarks(results);
          this.detectionResolve(allLandmarks);
          this.detectionResolve = null;
          this.detectionReject = null;
        }
      });

      // Set options
      holistic.setOptions({
        modelComplexity: this.config.modelComplexity || 1,
        smoothLandmarks: this.config.smoothLandmarks !== false,
        enableSegmentation: this.config.enableSegmentation || false,
        refineFaceLandmarks: this.config.refineFaceLandmarks || false,
        minDetectionConfidence: this.config.minPoseDetectionConfidence || 0.5,
        minTrackingConfidence: this.config.minTrackingConfidence || 0.5,
      });

      // Initialize with better error handling
      try {
        console.log('[Holistic] Initializing model...');
        await holistic.initialize();
        console.log('[Holistic] Model initialized successfully');
      } catch (initError) {
        console.error('[Holistic] Initialization error:', initError);
        console.error('[Holistic] Error details:', {
          message: initError.message,
          stack: initError.stack,
          holisticPath: holisticPath,
        });
        throw new Error(`Failed to initialize Holistic model: ${initError.message}. Make sure all required files are in ${holisticPath}`);
      }

      this.model = holistic;
      this.isLoaded = true;
      return true;
    } catch (error) {
      console.error('Error loading Holistic model:', error);
      throw error;
    }
  }

  /**
   * Combine pose, face, and hand landmarks into a single array
   * Returns 543 landmarks: pose (33) + face (468) + leftHand (21) + rightHand (21)
   */
  combineLandmarks(holisticResults) {
    const allLandmarks = [];

    // Add pose landmarks (33) - use Holistic pose landmarks
    if (holisticResults?.poseLandmarks && holisticResults.poseLandmarks.length > 0) {
      allLandmarks.push(...holisticResults.poseLandmarks.map(landmark => ({
        x: landmark.x,
        y: landmark.y,
        z: landmark.z || 0,
        visibility: landmark.visibility !== undefined ? landmark.visibility : 1.0,
      })));
    } else {
      // No pose landmarks - return null
      return null;
    }

    // Add face landmarks (468) - MediaPipe Face Mesh from Holistic
    if (holisticResults?.faceLandmarks) {
      if (holisticResults.faceLandmarks.length > 0) {
        allLandmarks.push(...holisticResults.faceLandmarks.map(landmark => ({
          x: landmark.x,
          y: landmark.y,
          z: landmark.z || 0,
          visibility: landmark.visibility !== undefined ? landmark.visibility : 1.0,
        })));
      } else {
        // Face not detected - pad with nulls
        for (let i = 0; i < 468; i++) {
          allLandmarks.push(null);
        }
      }
    } else {
      // Face landmarks property doesn't exist - pad with nulls
      for (let i = 0; i < 468; i++) {
        allLandmarks.push(null);
      }
    }

    // Add left hand landmarks (21)
    if (holisticResults?.leftHandLandmarks) {
      if (holisticResults.leftHandLandmarks.length > 0) {
        allLandmarks.push(...holisticResults.leftHandLandmarks.map(landmark => ({
          x: landmark.x,
          y: landmark.y,
          z: landmark.z || 0,
          visibility: landmark.visibility !== undefined ? landmark.visibility : 1.0,
        })));
      } else {
        // Left hand not detected - pad with nulls
        for (let i = 0; i < 21; i++) {
          allLandmarks.push(null);
        }
      }
    } else {
      // Left hand landmarks property doesn't exist - pad with nulls
      for (let i = 0; i < 21; i++) {
        allLandmarks.push(null);
      }
    }

    // Add right hand landmarks (21)
    if (holisticResults?.rightHandLandmarks) {
      if (holisticResults.rightHandLandmarks.length > 0) {
        allLandmarks.push(...holisticResults.rightHandLandmarks.map(landmark => ({
          x: landmark.x,
          y: landmark.y,
          z: landmark.z || 0,
          visibility: landmark.visibility !== undefined ? landmark.visibility : 1.0,
        })));
      } else {
        // Right hand not detected - pad with nulls
        for (let i = 0; i < 21; i++) {
          allLandmarks.push(null);
        }
      }
    } else {
      // Right hand landmarks property doesn't exist - pad with nulls
      for (let i = 0; i < 21; i++) {
        allLandmarks.push(null);
      }
    }

    return allLandmarks;
  }

  async detect(video, timestamp) {
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    // Prevent multiple simultaneous detections
    if (this.pendingDetection) {
      // If there's already a pending detection, wait for it or return cached result
      try {
        return await this.pendingDetection;
      } catch (error) {
        return null;
      }
    }

    try {
      // Holistic uses a callback-based API, so we need to wrap it in a Promise
      this.pendingDetection = new Promise((resolve, reject) => {
        // Set timeout to prevent hanging
        const timeout = setTimeout(() => {
          this.pendingDetection = null;
          this.detectionResolve = null;
          this.detectionReject = null;
          reject(new Error('Holistic detection timeout'));
        }, 5000); // 5 second timeout

        // Store resolve/reject for the callback
        this.detectionResolve = (result) => {
          clearTimeout(timeout);
          this.pendingDetection = null;
          resolve(result);
        };
        this.detectionReject = (error) => {
          clearTimeout(timeout);
          this.pendingDetection = null;
          reject(error);
        };

        // Send frame to Holistic
        this.model.send({ image: video }).catch((error) => {
          clearTimeout(timeout);
          this.pendingDetection = null;
          this.detectionResolve = null;
          this.detectionReject = null;
          reject(error);
        });
      });

      return await this.pendingDetection;
    } catch (error) {
      console.error('Error running Holistic detection:', error);
      this.pendingDetection = null;
      return null;
    }
  }

  dispose() {
    if (this.model) {
      this.model.close().catch(console.error);
      this.model = null;
    }
    this.pendingDetection = null;
    this.detectionResolve = null;
    this.detectionReject = null;
  }
}

/**
 * MoveNet Lightning model implementation (TensorFlow.js)
 */
export class MoveNetModel extends BasePoseModel {
  async load() {
    try {
      console.log('Loading MoveNet model from local files...');
      console.log('Model URL:', this.config.modelUrl);
      const loadStartTime = performance.now();
      
      const isLocalPath = this.config.modelUrl.startsWith('/');
      
      const model = await tf.loadGraphModel(this.config.modelUrl, { 
        fromTFHub: !isLocalPath,
        requestInit: {
          cache: 'force-cache',
          headers: {
            'Accept': '*/*',
          },
        },
      });
      
      const loadTime = performance.now() - loadStartTime;
      console.log(`MoveNet model loaded in ${loadTime.toFixed(0)}ms`);
      
      this.model = model;
      this.isLoaded = true;
      return true;
    } catch (error) {
      console.error('Error loading MoveNet model:', error);
      console.error('Model URL:', this.config.modelUrl);
      console.error('Error details:', error.message);
      if (error.stack) {
        console.error('Stack trace:', error.stack);
      }
      throw error;
    }
  }

  async detect(video, timestamp) {
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    try {
      // MoveNet expects 192x192 image, int32 format
      // Use tf.tidy to automatically clean up intermediate tensors
      const keypoints = await tf.tidy(() => {
        const imageTensor = tf.browser.fromPixels(video);
        const resized = tf.image.resizeBilinear(imageTensor, [192, 192]);
        const casted = resized.cast('int32');
        const expanded = casted.expandDims(0);
        
        const predictions = this.model.predict(expanded);
        const keypointsTensor = predictions.squeeze();
        
        return keypointsTensor.arraySync();
      });
      
      const poseScore = keypoints[0][2];
      if (poseScore >= this.config.minPoseScore) {
        const landmarks = new Array(17);
        for (let i = 0; i < 17; i++) {
          const [y, x, confidence] = keypoints[i];
          landmarks[i] = {
            x: x,
            y: y,
            z: 0,
            visibility: confidence,
          };
        }
        return landmarks;
      }
      return null;
    } catch (error) {
      console.error('Error running MoveNet detection:', error);
      return null;
    }
  }

  dispose() {
    if (this.model) {
      this.model = null;
    }
  }
}

/**
 * Factory function to create pose detection models
 * Supports registered models via registry system
 * @param {string} modelType - Model type identifier (e.g., 'blazepose', 'movenet')
 * @param {Object} config - Model-specific configuration (optional, will use registry config if not provided)
 * @param {boolean} useWorker - Whether to use Web Worker for BlazePose (default: true)
 * @returns {BasePoseModel} Instance of the requested model
 */
export const createPoseModel = (modelType, config = null, useWorker = true) => {
  const normalizedType = modelType.toLowerCase();
  
  // Check if model is registered
  if (!isModelRegistered(normalizedType)) {
    const availableModels = getRegisteredModelTypes().join(', ');
    throw new Error(
      `Unsupported model type: ${modelType}. ` +
      `Available models: ${availableModels || 'none'}. ` +
      `Use registerModel() in poseConfig.js to add new models.`
    );
  }
  
  // Get config from registry if not provided
  const modelConfig = config || getModelConfig(normalizedType);
  
  // Get model class from registry
  const ModelClass = getModelClass(normalizedType);
  if (!ModelClass) {
    throw new Error(
      `No model class registered for model type: ${modelType}. ` +
      `Please provide a modelClass when registering the model.`
    );
  }
  
  // For BlazePose, check if we should use worker
  if (normalizedType === 'blazepose' && useWorker && modelConfig.useWorker !== false) {
    // Check if worker model class exists (BlazePoseWorkerModel)
    // For now, we'll use the main thread version if worker is not available
    // This can be extended to support worker models via registry
    return new BlazePoseModel(modelConfig);
  }
  
  // Create instance using registered model class
  return new ModelClass(modelConfig);
};

/**
 * Get model metadata from registry
 * @param {string} modelType - Model type identifier
 * @returns {Object} Model metadata
 */
export const getModelMetadata = (modelType) => {
  return getModelMetadataFromRegistry(modelType);
};

/**
 * Re-export registry functions for convenience
 */
export { 
  getRegisteredModelTypes,
  isModelRegistered,
  registerModel
};

