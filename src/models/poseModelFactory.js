/**
 * Pose Model Factory - Abstraction layer for different pose detection models
 * Extensible factory that supports any registered model
 */

import { PoseLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import * as tf from '@tensorflow/tfjs';
// import * as tflite from '@tensorflow/tfjs-tflite';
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

// /**
//  * BlazePose model implementation using Web Worker
//  */
// class BlazePoseWorkerModel extends BasePoseModel {
//   constructor(config) {
//     super(config);
//     this.workerManager = new BlazePoseWorkerManager();
//   }

//   async load() {
//     try {
//       await this.workerManager.initialize(this.config);
//       this.isLoaded = true;
//       return true;
//     } catch (error) {
//       console.error('Error loading BlazePose worker model:', error);
//       throw error;
//     }
//   }

//   async detect(video, timestamp) {
//     if (!this.isLoaded || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
//       return null;
//     }

//     try {
//       return await this.workerManager.detect(video, timestamp || performance.now());
//     } catch (error) {
//       console.error('Error running BlazePose worker detection:', error);
//       return null;
//     }
//   }

//   dispose() {
//     if (this.workerManager) {
//       this.workerManager.dispose();
//     }
//   }
// }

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



export class BlazePoseFaceModel extends BasePoseModel {
  constructor(config) {
    super(config);

    this.pendingDetection = null;
    this.detectionResolve = null;
    this.detectionReject = null;
  }

  async load() {
    // Get blazeFacePath from config, default to /models/blaze_face
    const blazeFacePath = this.config.blazeFacePath || '/models/blaze_face';
    const scriptSrc = `${blazeFacePath}/face_detection.js`;

    // STEP 1: Load MediaPipe JS
    await new Promise((resolve, reject) => {
      if (window.FaceDetection) return resolve();

      const script = document.createElement("script");
      script.src = scriptSrc;
      script.onload = () => {
        if (window.FaceDetection) resolve();
        else reject(new Error("FaceDetection global class NOT found."));
      };
      script.onerror = () => reject(new Error(`Failed to load ${scriptSrc}`));
      document.head.appendChild(script);
    });

    console.log("[BlazeFace] face_detection.js loaded");

    // STEP 2: Pre-load model files that MediaPipe's WASM will request directly
    // MediaPipe's WASM module makes direct file system calls that bypass locateFile
    // We need to pre-load and override these files using the internal Solution object
    const modelFiles = {
      'face_detection_short_range.tflite': `${blazeFacePath}/face_detection_short_range.tflite`,
      'face_detection_full_range_sparse.tflite': `${blazeFacePath}/face_detection_full_range.tflite`,
      'face_detection_short.binarypb': `${blazeFacePath}/face_detection_short.binarypb`,
      'face_detection_full.binarypb': `${blazeFacePath}/face_detection_full.binarypb`,
    };

    // Pre-load all model files
    const loadedFiles = {};
    for (const [fileName, filePath] of Object.entries(modelFiles)) {
      try {
        const response = await fetch(filePath);
        if (response.ok) {
          const arrayBuffer = await response.arrayBuffer();
          const mediapipePath = `third_party/mediapipe/modules/face_detection/${fileName}`;
          loadedFiles[mediapipePath] = arrayBuffer;
          console.log(`[BlazeFace] Pre-loaded: ${fileName} -> ${mediapipePath}`);
        } else {
          console.warn(`[BlazeFace] Failed to load ${filePath}: ${response.status}`);
        }
      } catch (err) {
        console.warn(`[BlazeFace] Error loading ${filePath}:`, err);
      }
    }

    // STEP 3: Initialize detector with locateFile
    const detector = new window.FaceDetection({
      locateFile: (file, prefix) => {
        // Log file requests for debugging
        console.log('[BlazeFace] locateFile requested:', file, 'prefix:', prefix);

        // If file already starts with blazeFacePath, return as-is
        if (file.startsWith(blazeFacePath)) {
          return file;
        }

        // If file is an absolute URL (http/https), return as-is
        if (file.startsWith('http://') || file.startsWith('https://')) {
          return file;
        }

        // CRITICAL: Handle MediaPipe's internal path: third_party/mediapipe/modules/face_detection/filename
        // This is the path MediaPipe's WASM module uses internally
        // Extract filename and resolve to our blaze_face directory
        if (file.includes('third_party/mediapipe/modules/face_detection/')) {
          const fileName = file.split('/').pop();
          const resolvedPath = `${blazeFacePath}/${fileName}`;
          console.log('[BlazeFace] Resolved MediaPipe internal path:', resolvedPath, 'from:', file);
          return resolvedPath;
        }

        // Remove any leading slashes, dots, or path separators
        let cleanFile = file.replace(/^\/+/, '').replace(/^\.\//, '').replace(/^\.\.\//, '');

        // Extract just the filename if there's a path
        const fileName = cleanFile.split('/').pop();

        // Check if file is a MediaPipe BlazeFace asset
        const isBlazeFaceAsset = 
          file.includes('face_detection') || 
          file.includes('blaze_face') ||
          file.includes('wasm') || 
          file.includes('mediapipe') ||
          file.endsWith('.data') || 
          file.endsWith('.binarypb') ||
          file.endsWith('.tflite') ||
          file.endsWith('.bin') ||
          fileName.includes('face_detection') ||
          fileName.includes('blaze_face') ||
          fileName.includes('wasm');

        if (isBlazeFaceAsset) {
          // Use the filename directly (files should be in the blaze_face directory root)
          const resolvedPath = `${blazeFacePath}/${fileName}`;
          console.log('[BlazeFace] Resolved path:', resolvedPath, 'from:', file);
          return resolvedPath;
        }

        // For other files, return as-is (might be relative paths or absolute URLs)
        return file;
      }
    });

    // STEP 4: Override files using the internal Solution object (detector.g)
    // This must be done before initialize() is called
    if (detector.g && typeof detector.g.overrideFile === 'function') {
      for (const [mediapipePath, fileData] of Object.entries(loadedFiles)) {
        if (fileData) {
          detector.g.overrideFile(mediapipePath, fileData);
          console.log(`[BlazeFace] Overrode file via Solution.overrideFile: ${mediapipePath}`);
        }
      }
    } else {
      console.warn('[BlazeFace] detector.g.overrideFile not available, files may not load correctly');
    }

    // Supported BlazeFace options
    detector.setOptions({
      modelSelection: 0,  // short-range
      minDetectionConfidence: 0.5,
    });

    detector.onResults((results) => {
      if (this.detectionResolve) {
        const faceLandmarks = this.extractLandmarks(results);

        this.detectionResolve(faceLandmarks);
        this.pendingDetection = null;
        this.detectionResolve = null;
        this.detectionReject = null;
      }
    });

    // Init
    try {
      console.log("[BlazeFace] Initializing model...");
      await detector.initialize();
      console.log("[BlazeFace] Model initialized.");
    } catch (err) {
      console.error("[BlazeFace] Init failed:", err);
      throw err;
    }

    this.model = detector;
    this.isLoaded = true;
    return true;
  }

  extractLandmarks(results) {
    if (!results?.detections?.length) return [];
    const det = results.detections[0];
    if (!det.landmarks) return [];

    return det.landmarks.map((lm) => ({
      x: lm.x,
      y: lm.y,
      z: lm.z || 0,
      visibility: 1,
    }));
  }

  async detect(video) {
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA)
      return null;

    if (this.pendingDetection) {
      try {
        return await this.pendingDetection;
      } catch {
        return null;
      }
    }

    this.pendingDetection = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingDetection = null;
        reject(new Error("Face detection timeout"));
      }, 3000);

      this.detectionResolve = (res) => { clearTimeout(timeout); resolve(res); };
      this.detectionReject = (err) => { clearTimeout(timeout); reject(err); };

      this.model.send({ image: video }).catch((err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    return this.pendingDetection;
  }

  dispose() {
    if (this.model) this.model.close().catch(console.error);
    this.model = null;
    this.pendingDetection = null;
    this.detectionResolve = null;
    this.detectionReject = null;
  }
}


// export class BlazePoseFaceModel extends BasePoseModel {
//   constructor(config) {
//     super(config);

//     this.pendingDetection = null;
//     this.detectionResolve = null;
//     this.detectionReject = null;
//   }

//   async load() {
//     const scriptSrc = "/face_detection.js"; // moved to public/

//     // STEP 1 → Load face_detection.js dynamically
//     await new Promise((resolve, reject) => {
//       if (window.FaceDetection) return resolve();

//       const script = document.createElement("script");
//       script.src = scriptSrc;
//       script.onload = () => {
//         if (window.FaceDetection) resolve();
//         else reject(new Error("FaceDetection global class NOT found."));
//       };
//       script.onerror = () => reject(new Error("Failed to load face_detection.js"));
//       document.head.appendChild(script);
//     });

//     console.log("[BlazeFace] Script loaded. Initializing…");

//     // STEP 2 → Initialize MediaPipe face detector
//     const detector = new window.FaceDetection({
//       locateFile: (file, prefix) => {

//         // Log ALL file requests for debugging
//         console.log('[BlazeFace] locateFile requested:', file, 'prefix:', prefix);
        
//         // If file already starts with /, check if it's a third_party path
//         if (file.startsWith('/')) {
//           if (file.includes('third_party/mediapipe/modules/face_detection/')) {
//             console.log('[BlazeFace] Already absolute third_party path:', file);
//             return file;
//           }
//           // Other absolute paths - return as-is
//           return file;
//         }
        
//         // If file is an absolute URL (http/https), return as-is
//         if (file.startsWith('http://') || file.startsWith('https://')) {
//           return file;
//         }
        
//         // Handle MediaPipe internal path pattern: third_party/mediapipe/modules/face_detection/filename
//         // This can come with or without leading slash
//         if (file.includes('third_party/mediapipe/modules/face_detection/')) {
//           // Ensure it starts with / for web server
//           const resolvedPath = `/${file}`;
//           console.log('[BlazeFace] Resolved MediaPipe internal path:', resolvedPath, 'from:', file);
//           return resolvedPath;
//         }
        
//         // Handle model files (tflite) and graph files (binarypb) that MediaPipe requests
//         // These need to be mapped to the third_party directory
//         if (file.endsWith('.tflite') || file.endsWith('.binarypb')) {
//           // Check if it's a face detection file
//           if (file.includes('face_detection')) {
//             // Extract just the filename if there's a path
//             const fileName = file.split('/').pop();
//             const resolvedPath = `/third_party/mediapipe/modules/face_detection/${fileName}`;
//             console.log('[BlazeFace] Resolved model/graph file:', resolvedPath, 'from:', file);
//             return resolvedPath;
//           }
//         }
        
//         // All other files (WASM, JS) are served from public root, so prepend /
//         const resolvedPath = `/${file}`;
//         console.log('[BlazeFace] Resolved to public root:', resolvedPath, 'from:', file);
        
//         return resolvedPath;
//       }
//     });

//     // Set BlazeFace options (CORRECT - only these options are supported)
//     detector.setOptions({
//       modelSelection: 0,  // 0 = short-range, 1 = full-range
//       minDetectionConfidence: 0.5,
//     });

//     detector.onResults((results) => {
//       if (this.detectionResolve) {
//         const faceLandmarks = this.extractLandmarks(results);
//         this.detectionResolve(faceLandmarks);

//         this.pendingDetection = null;
//         this.detectionResolve = null;
//         this.detectionReject = null;
//       }
//     });

//     try {
//       console.log("[BlazeFace] Starting initialization...");
//       await detector.initialize();
//       console.log("[BlazeFace] Model initialized successfully.");
//     } catch (err) {
//       console.error("[BlazeFace] Initialization failed:", err);
//       console.error("[BlazeFace] Error details:", {
//         message: err.message,
//         stack: err.stack,
//       });
//       throw err;
//     }

//     this.model = detector;
//     this.isLoaded = true;
//     return true;
//   }

//   extractLandmarks(results) {
//     if (!results?.detections?.length) return [];

//     const det = results.detections[0];
//     if (!det.landmarks) return [];

//     return det.landmarks.map((lm) => ({
//       x: lm.x,
//       y: lm.y,
//       z: lm.z || 0,
//       visibility: 1.0,
//     }));
//   }

//   async detect(video) {
//     if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA)
//       return null;

//     if (this.pendingDetection) {
//       try {
//         return await this.pendingDetection;
//       } catch {
//         return null;
//       }
//     }

//     this.pendingDetection = new Promise((resolve, reject) => {
//       const timeout = setTimeout(() => {
//         this.pendingDetection = null;
//         reject(new Error("Face detection timeout"));
//       }, 3000);

//       this.detectionResolve = (res) => {
//         clearTimeout(timeout);
//         resolve(res);
//       };

//       this.detectionReject = (err) => {
//         clearTimeout(timeout);
//         reject(err);
//       };

//       this.model.send({ image: video }).catch((err) => {
//         clearTimeout(timeout);
//         reject(err);
//       });
//     });

//     return this.pendingDetection;
//   }

//   dispose() {
//     if (this.model) {
//       this.model.close().catch(console.error);
//     }

//     this.model = null;
//     this.pendingDetection = null;
//     this.detectionResolve = null;
//     this.detectionReject = null;
//   }
// }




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

export class BlazePoseLiteModel extends BasePoseModel {
  async load() {
    try {
      console.log('[BlazePoseLite] Loading model from:', this.config.modelUrl);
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
      console.log(`[BlazePoseLite] Model loaded successfully in ${loadTime.toFixed(0)}ms`);
      
      // Log model input/output shapes for debugging
      if (model.inputs && model.inputs.length > 0) {
        console.log('[BlazePoseLite] Model inputs:', model.inputs.map(inp => ({
          name: inp.name,
          shape: inp.shape,
          dtype: inp.dtype
        })));
      }
      if (model.outputs && model.outputs.length > 0) {
        console.log('[BlazePoseLite] Model outputs:', model.outputs.map(out => ({
          name: out.name,
          shape: out.shape,
          dtype: out.dtype
        })));
      }
      
      this.model = model;
      this.isLoaded = true;
      return true;
    } catch (error) {
      console.error('[BlazePoseLite] Error loading model:', error);
      console.error('[BlazePoseLite] Model URL:', this.config.modelUrl);
      console.error('[BlazePoseLite] Error details:', error.message);
      if (error.stack) {
        console.error('[BlazePoseLite] Stack trace:', error.stack);
      }
      throw error;
    }
  }
  
  async detect(video, timestamp) {
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }
    
    try {
      const videoWidth = video.videoWidth;
      const videoHeight = video.videoHeight;
      
      let poseFlagValue = 1.0; // Default confidence
      
      const keypoints = await tf.tidy(() => {
        const imageTensor = tf.browser.fromPixels(video);
        // BlazePose Lite typically expects 256x256 input
        const resized = tf.image.resizeBilinear(imageTensor, [256, 256]);
        // Normalize to [0, 1] range (BlazePose expects normalized input)
        const normalized = resized.div(255.0);
        const expanded = normalized.expandDims(0);
        
        const predictions = this.model.predict(expanded);
        
        // Handle different output formats
        // BlazePose Lite may output a single tensor or multiple tensors
        let keypointsTensor = null;
        const allOutputs = Array.isArray(predictions) ? predictions : [predictions];
        
        if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
          console.log('[BlazePoseLite] All model outputs:', allOutputs.length);
          allOutputs.forEach((pred, idx) => {
            console.log(`[BlazePoseLite] Output ${idx}:`, {
              shape: pred.shape,
              dtype: pred.dtype,
              size: pred.size,
            });
          });
        }
        
        // Based on model signature, outputs are:
        // Identity_3:0: [-1, 1] - pose flag
        // Identity_4:0: [-1, 117] - world 3D (33*3.5 or structured)
        // Identity_1:0: [-1, 256, 256, 1] - segmentation
        // Identity:0: [-1, 64, 64, 39] - heatmap
        // Identity_2:0: [-1, 195] - 2D landmarks (likely 33 keypoints with 5-6 values each)
        
        // Try to find outputs by name first
        let poseFlagTensor = null;
        let landmarks2DTensor = null;
        let landmarks3DTensor = null;
        
        for (let i = 0; i < allOutputs.length; i++) {
          const output = allOutputs[i];
          const shape = output.shape;
          const size = shape ? shape.reduce((a, b) => a * b, 1) : 0;
          
          // Pose flag: shape [1, 1] or [-1, 1]
          if (shape && shape.length === 2 && (shape[1] === 1 || shape[0] === 1)) {
            poseFlagTensor = output;
            // Extract pose flag value immediately (before tensor disposal)
            try {
              const flagArray = output.arraySync();
              if (Array.isArray(flagArray) && flagArray.length > 0) {
                poseFlagValue = Array.isArray(flagArray[0]) ? flagArray[0][0] : flagArray[0];
                if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
                  console.log(`[BlazePoseLite] Found pose flag tensor at index ${i}:`, shape, 'value:', poseFlagValue);
                }
              }
            } catch (e) {
              // Ignore errors, use default
            }
          }
          // 2D landmarks: shape [1, 195] or [-1, 195] (33 keypoints * ~6 values)
          else if (shape && shape.length === 2 && (shape[1] === 195 || size === 195)) {
            landmarks2DTensor = output;
            if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
              console.log(`[BlazePoseLite] Found 2D landmarks tensor at index ${i}:`, shape);
            }
          }
          // 3D landmarks: shape [1, 117] or [-1, 117]
          else if (shape && shape.length === 2 && (shape[1] === 117 || size === 117)) {
            landmarks3DTensor = output;
            if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
              console.log(`[BlazePoseLite] Found 3D landmarks tensor at index ${i}:`, shape);
            }
          }
        }
        
        // Use 2D landmarks if available, otherwise try to find by size
        if (landmarks2DTensor) {
          keypointsTensor = landmarks2DTensor;
        } else {
          // Fallback: find output with size around 195 (2D landmarks) or 117 (3D landmarks)
          for (const output of allOutputs) {
            const shape = output.shape;
            if (shape && shape.length === 2) {
              const size = shape.reduce((a, b) => a * b, 1);
              // Look for 195 (2D landmarks) or 117 (3D landmarks) or 99 (33*3)
              if (size === 195 || size === 117 || size === 99 || (size >= 90 && size <= 200)) {
                keypointsTensor = output;
                if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
                  console.log('[BlazePoseLite] Selected keypoints tensor by size:', {
                    shape: shape,
                    size: size,
                  });
                }
                break;
              }
            }
          }
        }
        
        // Last resort: use largest 1D or 2D output
        if (!keypointsTensor && allOutputs.length > 0) {
          keypointsTensor = allOutputs.reduce((best, current) => {
            const currentShape = current.shape;
            const bestShape = best.shape;
            const currentSize = currentShape ? currentShape.reduce((a, b) => a * b, 1) : 0;
            const bestSize = bestShape ? bestShape.reduce((a, b) => a * b, 1) : 0;
            // Prefer 1D or 2D outputs over 3D/4D
            const currentRank = currentShape ? currentShape.length : 0;
            const bestRank = bestShape ? bestShape.length : 0;
            if (currentRank <= 2 && (bestRank > 2 || currentSize > bestSize)) {
              return current;
            }
            return best;
          });
          
          if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
            console.log('[BlazePoseLite] Using fallback tensor as keypoints:', {
              shape: keypointsTensor.shape,
            });
          }
        }
        
        if (!keypointsTensor) {
          throw new Error('Could not find keypoints output in model predictions');
        }
        
        // Log tensor shape for debugging
        if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
          console.log('[BlazePoseLite] Keypoints tensor shape:', keypointsTensor.shape);
          console.log('[BlazePoseLite] Keypoints tensor dtype:', keypointsTensor.dtype);
        }
        
        // Squeeze to remove batch dimension if present
        let squeezed = keypointsTensor;
        if (squeezed.shape && squeezed.shape.length > 1 && squeezed.shape[0] === 1) {
          squeezed = squeezed.squeeze([0]); // Remove first dimension if it's 1
        } else {
          squeezed = squeezed.squeeze(); // Remove all dimensions of size 1
        }
        
        const result = squeezed.arraySync();
        
        // Ensure result is an array
        if (!Array.isArray(result)) {
          throw new Error(`Expected array from arraySync(), got ${typeof result}`);
        }
        
        return result;
      });
      
      // Debug: Log raw keypoints structure
      if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
        console.log('[BlazePoseLite] Raw keypoints:', {
          type: typeof keypoints,
          isArray: Array.isArray(keypoints),
          length: keypoints?.length,
          firstElement: keypoints?.[0],
          firstElementType: typeof keypoints?.[0],
          firstElementIsArray: Array.isArray(keypoints?.[0]),
          firstElementLength: keypoints?.[0]?.length,
          sample: Array.isArray(keypoints) ? keypoints.slice(0, 3) : 'Not an array',
          fullStructure: JSON.stringify(keypoints).substring(0, 200),
        });
      }
      
      // Ensure keypoints is an array
      if (!Array.isArray(keypoints)) {
        console.error('[BlazePoseLite] Keypoints is not an array:', typeof keypoints, keypoints);
        return null;
      }
      
      // BlazePose Lite outputs normalized coordinates (0-1) with shape [33, 3] or [33, 4]
      // Format: [x, y, z, visibility] or [x, y, visibility]
      // But it might also be a flat array or different shape
      if (!keypoints) {
        console.warn('[BlazePoseLite] No keypoints returned from model');
        return null;
      }
      
      // Handle different tensor shapes
      let processedKeypoints = keypoints;
      
      // If keypoints is a 2D array like [[x, y, z, v], ...] or [[x, y, v], ...]
      if (Array.isArray(keypoints) && keypoints.length > 0) {
        // Check if first element is an array (2D array)
        if (Array.isArray(keypoints[0])) {
          processedKeypoints = keypoints;
        } else {
          // Flat array - need to reshape based on total length
          const totalElements = keypoints.length;
          
          // Try different formats:
          // 195 = 33 * 5.9, likely 33 keypoints with 5-6 values each
          // 117 = 33 * 3.5, likely 33 keypoints with 3-4 values each (3D)
          // 99 = 33 * 3 (x, y, z)
          // 132 = 33 * 4 (x, y, z, visibility)
          // 165 = 33 * 5 (x, y, z, visibility, presence)
          
          if (totalElements === 195) {
            // 195 could be structured as:
            // Option 1: 33 keypoints * 5.9 (not possible)
            // Option 2: 39 keypoints * 5 = 195 (but BlazePose has 33)
            // Option 3: 33 keypoints with 5 values + 30 extra = 195
            // Option 4: Different structure entirely (maybe [x1, y1, z1, x2, y2, z2, ...] with visibility elsewhere)
            
            // Try multiple parsing strategies
            processedKeypoints = [];
            
            // Strategy 1: 33 keypoints with 5 values each [x, y, z, visibility, presence]
            const tryStrategy1 = () => {
              const result = [];
              const valuesPerKeypoint = 5;
              for (let i = 0; i < 33; i++) {
                const startIdx = i * valuesPerKeypoint;
                if (startIdx + 2 < totalElements) {
                  const x = keypoints[startIdx] || 0;
                  const y = keypoints[startIdx + 1] || 0;
                  const z = keypoints[startIdx + 2] || 0;
                  const visibility = (keypoints[startIdx + 3] !== undefined && keypoints[startIdx + 3] <= 1.0) 
                    ? keypoints[startIdx + 3] 
                    : ((keypoints[startIdx + 4] !== undefined && keypoints[startIdx + 4] <= 1.0)
                        ? keypoints[startIdx + 4]
                        : 1.0);
                  result.push([x, y, z, visibility]);
                }
              }
              return result;
            };
            
            // Strategy 2: 33 keypoints with 6 values each (195 / 33 = 5.9, so maybe 6)
            const tryStrategy2 = () => {
              const result = [];
              const valuesPerKeypoint = 6;
              for (let i = 0; i < 33; i++) {
                const startIdx = i * valuesPerKeypoint;
                if (startIdx + 2 < totalElements) {
                  const x = keypoints[startIdx] || 0;
                  const y = keypoints[startIdx + 1] || 0;
                  const z = keypoints[startIdx + 2] || 0;
                  const visibility = (keypoints[startIdx + 3] !== undefined && keypoints[startIdx + 3] <= 1.0) 
                    ? keypoints[startIdx + 3] 
                    : ((keypoints[startIdx + 4] !== undefined && keypoints[startIdx + 4] <= 1.0)
                        ? keypoints[startIdx + 4]
                        : 1.0);
                  result.push([x, y, z, visibility]);
                }
              }
              return result;
            };
            
            // Strategy 3: Try swapping x and y (in case coordinates are [y, x, z, ...])
            const tryStrategy3 = () => {
              const result = [];
              const valuesPerKeypoint = 5;
              for (let i = 0; i < 33; i++) {
                const startIdx = i * valuesPerKeypoint;
                if (startIdx + 2 < totalElements) {
                  const y = keypoints[startIdx] || 0; // First value might be y
                  const x = keypoints[startIdx + 1] || 0; // Second value might be x
                  const z = keypoints[startIdx + 2] || 0;
                  const visibility = (keypoints[startIdx + 3] !== undefined && keypoints[startIdx + 3] <= 1.0) 
                    ? keypoints[startIdx + 3] 
                    : ((keypoints[startIdx + 4] !== undefined && keypoints[startIdx + 4] <= 1.0)
                        ? keypoints[startIdx + 4]
                        : 1.0);
                  result.push([x, y, z, visibility]);
                }
              }
              return result;
            };
            
            // Try strategies and pick the one that gives reasonable coordinates
            const strategy1 = tryStrategy1();
            const strategy2 = tryStrategy2();
            const strategy3 = tryStrategy3();
            
            // Check which strategy gives coordinates in reasonable range (0-1 for normalized)
            const checkStrategy = (strategy) => {
              if (strategy.length !== 33) return false;
              const sample = strategy[0];
              if (!sample || sample.length < 2) return false;
              const x = sample[0];
              const y = sample[1];
              // Check if coordinates are in reasonable normalized range
              return x >= -0.1 && x <= 1.1 && y >= -0.1 && y <= 1.1;
            };
            
            if (checkStrategy(strategy1)) {
              processedKeypoints = strategy1;
              if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
                console.log('[BlazePoseLite] Using Strategy 1 (5 values per keypoint)');
              }
            } else if (checkStrategy(strategy2)) {
              processedKeypoints = strategy2;
              if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
                console.log('[BlazePoseLite] Using Strategy 2 (6 values per keypoint)');
              }
            } else if (checkStrategy(strategy3)) {
              processedKeypoints = strategy3;
              if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
                console.log('[BlazePoseLite] Using Strategy 3 (swapped x/y)');
              }
            } else {
              // Default to strategy 1
              processedKeypoints = strategy1;
              if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
                console.warn('[BlazePoseLite] All strategies failed validation, using Strategy 1 as default');
                console.log('[BlazePoseLite] Strategy 1 sample:', strategy1[0]);
                console.log('[BlazePoseLite] Strategy 2 sample:', strategy2[0]);
                console.log('[BlazePoseLite] Strategy 3 sample:', strategy3[0]);
              }
            }
            
            if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
              console.log('[BlazePoseLite] Parsed 195-length array:', {
                sampleKeypoint: processedKeypoints[0],
                sampleKeypoint11: processedKeypoints[11], // Left shoulder
                sampleKeypoint23: processedKeypoints[23], // Left hip
                sampleKeypoint27: processedKeypoints[27], // Left ankle
              });
            }
          } else if (totalElements === 117) {
            // 3D landmarks: 33 keypoints * 3.5, likely 33 * 3 = 99 + extras
            processedKeypoints = [];
            const valuesPerKeypoint = 3; // x, y, z
            for (let i = 0; i < 33; i++) {
              const startIdx = i * valuesPerKeypoint;
              if (startIdx + 2 < totalElements) {
                processedKeypoints.push([
                  keypoints[startIdx],     // x
                  keypoints[startIdx + 1], // y
                  keypoints[startIdx + 2], // z
                  1.0, // default visibility
                ]);
              }
            }
          } else if (totalElements === 33 * 4 || totalElements === 132) {
            // Reshape to [33, 4]
            processedKeypoints = [];
            for (let i = 0; i < 33; i++) {
              processedKeypoints.push([
                keypoints[i * 4],
                keypoints[i * 4 + 1],
                keypoints[i * 4 + 2],
                keypoints[i * 4 + 3]
              ]);
            }
          } else if (totalElements === 33 * 3 || totalElements === 99) {
            // Reshape to [33, 3]
            processedKeypoints = [];
            for (let i = 0; i < 33; i++) {
              processedKeypoints.push([
                keypoints[i * 3],
                keypoints[i * 3 + 1],
                keypoints[i * 3 + 2]
              ]);
            }
          } else if (totalElements === 33 * 5 || totalElements === 165) {
            // Reshape to [33, 5] - use first 4 values
            processedKeypoints = [];
            for (let i = 0; i < 33; i++) {
              processedKeypoints.push([
                keypoints[i * 5],
                keypoints[i * 5 + 1],
                keypoints[i * 5 + 2],
                keypoints[i * 5 + 3] || keypoints[i * 5 + 4] || 1.0, // visibility
              ]);
            }
          } else {
            console.warn('[BlazePoseLite] Unexpected keypoints length:', {
              length: keypoints.length,
              expected: '99, 117, 132, 165, or 195',
              got: keypoints.length
            });
            // Try to parse as 33 keypoints anyway
            const valuesPerKeypoint = Math.floor(totalElements / 33);
            if (valuesPerKeypoint >= 3) {
              processedKeypoints = [];
              for (let i = 0; i < 33; i++) {
                const startIdx = i * valuesPerKeypoint;
                if (startIdx + 2 < totalElements) {
                  processedKeypoints.push([
                    keypoints[startIdx],
                    keypoints[startIdx + 1],
                    keypoints[startIdx + 2],
                    keypoints[startIdx + 3] || 1.0, // visibility
                  ]);
                }
              }
            } else {
              return null;
            }
          }
        }
      }
      
      if (!processedKeypoints || processedKeypoints.length < 33) {
        console.warn('[BlazePoseLite] Unexpected keypoints shape after processing:', {
          length: processedKeypoints?.length,
          expected: 33,
          firstFew: processedKeypoints?.slice(0, 3)
        });
        return null;
      }
      
      // Use pose flag value extracted from tensor (or default 1.0)
      let poseScore = poseFlagValue;
      
      // Fallback: use average visibility from keypoints if pose flag wasn't found
      if (poseScore === 1.0 && processedKeypoints[0] && Array.isArray(processedKeypoints[0])) {
        const firstKeypoint = processedKeypoints[0];
        if (firstKeypoint.length >= 3) {
          // Use average visibility as pose score
          const visibilities = processedKeypoints.slice(0, 33).map(kp => {
            // Try different indices for visibility
            return kp[3] !== undefined ? kp[3] : (kp[2] !== undefined && kp[2] <= 1.0 ? kp[2] : 1.0);
          }).filter(v => v !== undefined && v >= 0);
          
          if (visibilities.length > 0) {
            poseScore = visibilities.reduce((a, b) => a + b, 0) / visibilities.length;
          }
        }
      }
      
      if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
        console.log('[BlazePoseLite] Pose score:', poseScore, 'threshold:', this.config.minPoseScore);
        console.log('[BlazePoseLite] Will process landmarks:', poseScore >= this.config.minPoseScore);
      }
      
      // For debugging: always process landmarks if in development mode (first time)
      const shouldProcess = poseScore >= this.config.minPoseScore || 
                           (process.env.NODE_ENV === 'development' && !this._debugLogged);
      
      if (shouldProcess) {
        const landmarks = new Array(33);
        for (let i = 0; i < 33; i++) {
          const kp = processedKeypoints[i];
          if (!kp || !Array.isArray(kp)) {
            console.warn(`[BlazePoseLite] Invalid keypoint at index ${i}:`, kp);
            continue;
          }
          
          // Handle different output formats:
          // Format 1: [x, y, z, visibility] - normalized coordinates (0-1)
          // Format 2: [x, y, visibility] - normalized coordinates (0-1)
          // Format 3: [y, x, confidence] - pixel coordinates (like MoveNet, needs normalization)
          let x, y, z, visibility;
          
          if (kp.length >= 4) {
            // Format 1: [x, y, z, visibility] - normalized coordinates
            [x, y, z, visibility] = kp;
          } else if (kp.length === 3) {
            // Could be [x, y, visibility] (normalized) or [y, x, confidence] (pixel)
            // Check if coordinates are normalized (0-1) or pixel coordinates
            if (kp[0] <= 1.0 && kp[1] <= 1.0) {
              // Normalized: [x, y, visibility]
              [x, y] = kp;
              visibility = kp[2] || 0;
              z = 0;
            } else {
              // Could be pixel coordinates: [y, x, confidence] (like MoveNet)
              // Or normalized: [x, y, visibility] but values > 1
              // Try to detect format by checking value ranges
              if (kp[0] > 1.0 || kp[1] > 1.0) {
                // Pixel coordinates: [y, x, confidence] (like MoveNet)
                [y, x] = kp;
                visibility = kp[2] || 0;
                z = 0;
                // Normalize: convert from 256x256 model output to 0-1 range
                x = x / 256;
                y = y / 256;
              } else {
                // Normalized: [x, y, visibility]
                [x, y] = kp;
                visibility = kp[2] || 0;
                z = 0;
              }
            }
          } else {
            console.warn(`[BlazePoseLite] Unexpected keypoint format at index ${i}:`, kp);
            continue;
          }
          
          // IMPORTANT: Keep coordinates in normalized format (0-1) to match BlazePose (MediaPipe)
          // This is required for:
          // 1. Angle calculations (minDistance = 0.03 assumes normalized coordinates)
          // 2. Drawing functions (they multiply by canvas dimensions)
          // 3. Consistency with other BlazePose models
          
          // Clamp coordinates to [0, 1] range to ensure they're normalized
          x = Math.max(0, Math.min(1, x));
          y = Math.max(0, Math.min(1, y));
          
          landmarks[i] = {
            x: x,
            y: y,
            z: z || 0,
            visibility: visibility || 0,
          };
        }
        
        // Debug logging: verify landmark format (first detection only)
        if (process.env.NODE_ENV === 'development' && !this._debugLogged) {
          const sampleLandmark = landmarks[11]; // Left shoulder
          const nose = landmarks[0];
          const leftAnkle = landmarks[27];
          const rightAnkle = landmarks[28];
          const validLandmarks = landmarks.filter(l => l && l.x !== undefined && l.y !== undefined);
          
          // Calculate person height in normalized coordinates
          let personHeightNormalized = null;
          if (nose && leftAnkle && nose.y !== undefined && leftAnkle.y !== undefined) {
            personHeightNormalized = Math.abs(nose.y - leftAnkle.y);
          }
          
          console.log('[BlazePoseLite] Sample landmark format:', {
            index: 11,
            x: sampleLandmark?.x,
            y: sampleLandmark?.y,
            z: sampleLandmark?.z,
            visibility: sampleLandmark?.visibility,
            isNormalized: sampleLandmark?.x <= 1.0 && sampleLandmark?.y <= 1.0,
            landmarksCount: landmarks.length,
            validLandmarksCount: validLandmarks.length,
            nose: { x: nose?.x, y: nose?.y, visibility: nose?.visibility },
            leftAnkle: { x: leftAnkle?.x, y: leftAnkle?.y, visibility: leftAnkle?.visibility },
            rightAnkle: { x: rightAnkle?.x, y: rightAnkle?.y, visibility: rightAnkle?.visibility },
            personHeightNormalized: personHeightNormalized,
            // Check coordinate ranges
            xRange: landmarks.filter(l => l).map(l => l.x).filter(x => x !== undefined),
            yRange: landmarks.filter(l => l).map(l => l.y).filter(y => y !== undefined),
            sampleKeypoints: processedKeypoints.slice(0, 3),
          });
          this._debugLogged = true;
        }
        
        return landmarks;
      }
      return null;
    } catch (error) {
      console.error('[BlazePoseLite] Error running detection:', error);
      console.error('[BlazePoseLite] Error details:', error.message);
      if (error.stack) {
        console.error('[BlazePoseLite] Stack trace:', error.stack);
      }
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

