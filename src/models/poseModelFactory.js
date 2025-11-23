/**
 * Pose Model Factory - Abstraction layer for different pose detection models
 * Extensible factory that supports any registered model
 */

import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import * as tf from '@tensorflow/tfjs';
import { 
  getModelConfig, 
  getModelMetadata as getModelMetadataFromRegistry,
  getModelFactoryFunction,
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
class BlazePoseModel extends BasePoseModel {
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
 * MoveNet Lightning model implementation (TensorFlow.js)
 */
class MoveNetModel extends BasePoseModel {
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

class MediaPipeHolistic extends BasePoseModel {
  constructor(config) {
    super(config);
    this.lastResults = null;
    this.resultsPromise = null;
    this.resultsResolver = null;
    this.Holistic = null;
    this.scriptLoaded = false;
    // Use BlazePose for pose detection (more reliable)
    this.blazePoseModel = null;
    this.useBlazePoseForPose = true; // Use BlazePose for pose detection
  }

  async loadScript() {
    return new Promise((resolve, reject) => {
      // Check if already loaded
      if (window.Holistic) {
        this.Holistic = window.Holistic;
        this.scriptLoaded = true;
        resolve();
        return;
      }

      // Check if script is already being loaded
      const existingScript = document.querySelector('script[src="/models/holistic/holistic.js"]');
      if (existingScript) {
        existingScript.addEventListener('load', () => {
          this.Holistic = window.Holistic;
          this.scriptLoaded = true;
          resolve();
        });
        existingScript.addEventListener('error', reject);
        return;
      }

      // Load the script
      const script = document.createElement('script');
      script.src = '/models/holistic/holistic.js';
      script.type = 'text/javascript';
      script.onload = () => {
        this.Holistic = window.Holistic;
        this.scriptLoaded = true;
        resolve();
      };
      script.onerror = () => {
        reject(new Error('Failed to load Holistic script'));
      };
      document.head.appendChild(script);
    });
  }

  async load() {
    try {
      // Load BlazePose for pose detection (more reliable than Holistic's pose)
      if (this.useBlazePoseForPose) {
        try {
          const vision = await FilesetResolver.forVisionTasks(this.config.wasmPath || '/wasm');
          const poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: this.config.modelAssetPath || '/models/pose_landmarker_heavy.task',
              delegate: this.config.delegate || 'GPU',
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: this.config.minPoseDetectionConfidence || 0.5,
            minPosePresenceConfidence: this.config.minPosePresenceConfidence || 0.5,
            minTrackingConfidence: this.config.minTrackingConfidence || 0.5,
          });
          this.blazePoseModel = poseLandmarker;
        } catch (blazePoseError) {
          console.warn('[Holistic] Failed to load BlazePose, will use Holistic for pose:', blazePoseError);
          this.useBlazePoseForPose = false;
        }
      }

      // Load the Holistic script if not already loaded
      if (!this.scriptLoaded) {
        await this.loadScript();
      }

      if (!this.Holistic) {
        throw new Error('Holistic class not found. Make sure holistic.js is loaded.');
      }

      // Holistic uses a callback-based API, so we need to set up the results handler
      const holistic = new this.Holistic({
        locateFile: (file) => {
          // Point to the holistic directory for WASM and other assets
          return `${this.config.holisticPath || '/models/holistic'}/${file}`;
        }
      });

      // Set up options - disable pose detection if using BlazePose
      holistic.setOptions({
        modelComplexity: this.config.modelComplexity || 1,
        smoothLandmarks: this.config.smoothLandmarks !== false,
        enableSegmentation: this.config.enableSegmentation || false,
        refineFaceLandmarks: this.config.refineFaceLandmarks || false,
        minDetectionConfidence: this.config.minPoseDetectionConfidence || 0.5,
        minTrackingConfidence: this.config.minTrackingConfidence || 0.5,
      });

      // Set up results callback - Holistic uses a callback-based API
      holistic.onResults((results) => {
        // Store results immediately
        this.lastResults = results;
        
        // Always resolve if we have a resolver waiting
        if (this.resultsResolver) {
          this.resultsResolver(results);
          this.resultsResolver = null;
          this.resultsPromise = null;
        }
      });

      // Initialize the model
      await holistic.initialize();
      
      this.model = holistic;
      this.isLoaded = true;
      return true;
    } catch (error) {
      console.error('Error loading MediaPipe Holistic model:', error);
      throw error;
    }
  }

  async detect(video, timestamp) {
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    try {
      let poseLandmarks = null;
      
      // Use BlazePose for pose detection if available (more reliable)
      if (this.useBlazePoseForPose && this.blazePoseModel) {
        try {
          const blazePoseResult = this.blazePoseModel.detectForVideo(video, timestamp || performance.now());
          
          if (blazePoseResult.landmarks && blazePoseResult.landmarks.length > 0) {
            poseLandmarks = blazePoseResult.landmarks[0].map(landmark => ({
              x: landmark.x,
              y: landmark.y,
              z: landmark.z || 0,
              visibility: landmark.visibility || 1.0,
            }));
          }
        } catch (blazePoseError) {
          console.warn('[Holistic] BlazePose detection failed, falling back to Holistic:', blazePoseError);
        }
      }

      // Get face and hand landmarks from Holistic
      // Holistic uses a callback-based API, so we need to create a promise
      // to wait for the results
      // Clear any existing promise/resolver to avoid race conditions
      if (this.resultsPromise) {
        this.resultsPromise = null;
        this.resultsResolver = null;
      }

      // Create a new promise for each detection
      this.resultsPromise = new Promise((resolve) => {
        this.resultsResolver = resolve;
      });

      // Send the frame to Holistic for face and hand detection
      // This will trigger the onResults callback
      // Note: send() is async but doesn't wait for results - results come via callback
      // Holistic expects: { image: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement }
      
      try {
        // Verify video is in correct format
        if (!(video instanceof HTMLVideoElement || video instanceof HTMLImageElement || video instanceof HTMLCanvasElement)) {
          console.error('[Holistic] Invalid video format. Expected HTMLVideoElement, HTMLImageElement, or HTMLCanvasElement, got:', video?.constructor?.name);
          throw new Error(`Invalid input format: ${video?.constructor?.name}`);
        }
        
        await this.model.send({ image: video });
      } catch (sendError) {
        console.error('[Holistic] Error sending frame:', sendError);
        console.error('[Holistic] Send error details:', {
          errorMessage: sendError?.message,
          errorStack: sendError?.stack,
          videoInfo: {
            type: video?.constructor?.name,
            readyState: video?.readyState,
            width: video?.videoWidth,
            height: video?.videoHeight,
          },
        });
        // If send fails, try to use lastResults
        if (this.lastResults) {
          if (this.resultsResolver) {
            this.resultsResolver(this.lastResults);
            this.resultsResolver = null;
            this.resultsPromise = null;
          }
        } else {
          throw sendError;
        }
      }

      // Wait for results (with longer timeout and fallback to lastResults)
      const timeoutPromise = new Promise((resolveTimeout, reject) => {
        setTimeout(() => {
          // If timeout, try to use lastResults as fallback
          if (this.lastResults) {
            resolveTimeout(this.lastResults);
          } else {
            reject(new Error('Holistic detection timeout'));
          }
        }, 2000); // Increased timeout to 2 seconds
      });

      let holisticResults;
      try {
        holisticResults = await Promise.race([this.resultsPromise, timeoutPromise]);
      } catch (error) {
        // If both promise and timeout failed, try lastResults
        if (this.lastResults) {
          holisticResults = this.lastResults;
        } else {
          // If we have BlazePose pose, we can still return results with just pose
          if (poseLandmarks && poseLandmarks.length > 0) {
            holisticResults = { poseLandmarks: null, faceLandmarks: null, leftHandLandmarks: null, rightHandLandmarks: null };
          } else {
            throw error;
          }
        }
      }
      
      // Use lastResults if promise returned empty results but callback had data
      if (!holisticResults || (!holisticResults.poseLandmarks && !holisticResults.faceLandmarks && !holisticResults.leftHandLandmarks && !holisticResults.rightHandLandmarks)) {
        if (this.lastResults && (this.lastResults.poseLandmarks || this.lastResults.faceLandmarks || this.lastResults.leftHandLandmarks || this.lastResults.rightHandLandmarks)) {
          holisticResults = this.lastResults;
        }
      }
      
      // Combine pose (from BlazePose or Holistic), face, and hands
      // Into a single array: pose (33) + face (468) + leftHand (21) + rightHand (21) = 543
      const allLandmarks = [];
      
      // Add pose landmarks (33) - use BlazePose if available, otherwise Holistic
      if (poseLandmarks && poseLandmarks.length > 0) {
        // Use BlazePose pose landmarks
        allLandmarks.push(...poseLandmarks);
      } else if (holisticResults?.poseLandmarks && holisticResults.poseLandmarks.length > 0) {
        // Fallback to Holistic pose landmarks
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
      // Check if faceLandmarks exists (even if empty array)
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
      
      // Debug: Log final landmark count
      if (process.env.NODE_ENV === 'development') {
        const nonNullCount = allLandmarks.filter(l => l !== null).length;
        console.log('[Holistic] Final landmark array:', {
          total: allLandmarks.length,
          nonNull: nonNullCount,
          expected: 543,
          pose: poseLandmarks?.length || holisticResults?.poseLandmarks?.length || 0,
          face: holisticResults?.faceLandmarks?.length || 0,
          leftHand: holisticResults?.leftHandLandmarks?.length || 0,
          rightHand: holisticResults?.rightHandLandmarks?.length || 0,
          usingBlazePosePose: !!poseLandmarks,
        });
      }
      
      // Filter out null landmarks before returning (smoother can't handle nulls)
      // But we need to maintain the 543 count for schema identification
      // So we'll return only non-null landmarks - the schema will handle partial results
      const nonNullLandmarks = allLandmarks.filter(l => l !== null);
      
      // If we have pose landmarks, return them plus face/hands (even if some are null)
      // Return full array with nulls - the schema needs this to identify as Holistic (543 landmarks)
      // But we'll need to filter nulls in the handler before smoothing
      return allLandmarks;
    } catch (error) {
      console.error('Error running MediaPipe Holistic detection:', error);
      // Reset promise on error
      this.resultsPromise = null;
      this.resultsResolver = null;
      // Try to use lastResults as fallback
      if (this.lastResults) {
        // Recursively call with lastResults (but prevent infinite recursion)
        if (!this._usingFallback) {
          this._usingFallback = true;
          const result = await this.detect(video, timestamp);
          this._usingFallback = false;
          return result;
        }
      }
      return null;
    }
  }

  dispose() {
    if (this.model) {
      this.model.close().catch(err => {
        console.error('Error closing Holistic model:', err);
      });
      this.model = null;
    }
    if (this.blazePoseModel) {
      this.blazePoseModel = null;
    }
    this.lastResults = null;
    this.resultsPromise = null;
    this.resultsResolver = null;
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
  
  // Check if model has a custom factory function
  const customFactory = getModelFactoryFunction(normalizedType);
  if (customFactory) {
    return customFactory(modelConfig, useWorker);
  }
  
  // Default factory logic for built-in models
  switch (normalizedType) {
    case 'blazepose':
      return  new BlazePoseModel(modelConfig);
    case 'movenet':
    case 'movenet-lightning':
      return new MoveNetModel(modelConfig);
    case 'holistic':
      return new MediaPipeHolistic(modelConfig);
    default:
      throw new Error(
        `No factory function registered for model type: ${modelType}. ` +
        `Please provide a factoryFunction when registering the model.`
      );
  }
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

