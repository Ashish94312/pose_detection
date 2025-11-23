  // Multi-Model Pose Detection Configuration
  // Extensible model registry system - add as many models as you want!

  /**
   * Model Registry - Central registry for all pose detection models
   * To add a new model, simply call registerModel() with the model configuration
   */
  const modelRegistry = new Map();

  /**
   * Register a new pose detection model
   * @param {string} modelType - Unique identifier for the model (e.g., 'blazepose', 'movenet', 'posenet')
   * @param {Object} config - Model configuration object
   * @param {Object} metadata - Model metadata (name, provider, keypoints, etc.)
   * @param {Function} factoryFunction - Optional factory function to create model instances
   * @param {Function} handlerFunction - Optional handler function for model-specific inference
   */
  export const registerModel = (modelType, config, metadata, factoryFunction = null, handlerFunction = null) => {
    const normalizedType = modelType.toLowerCase();
    
    if (modelRegistry.has(normalizedType)) {
      console.warn(`Model '${normalizedType}' is already registered. Overwriting...`);
    }
    
    modelRegistry.set(normalizedType, {
      modelType: normalizedType,
      config: { ...config, modelType: normalizedType },
      metadata: {
        name: metadata.name || normalizedType,
        provider: metadata.provider || 'Unknown',
        keypoints: metadata.keypoints || 0,
        has3D: metadata.has3D || false,
        hasWorldLandmarks: metadata.hasWorldLandmarks || false,
        description: metadata.description || `Pose detection model: ${normalizedType}`,
        ...metadata,
      },
      factoryFunction,
      handlerFunction,
    });
    
    console.log(`✓ Registered model: ${normalizedType} (${metadata.name || normalizedType})`);
  };

  /**
   * Get all registered model types
   * @returns {Array<string>} Array of registered model type identifiers
   */
  export const getRegisteredModelTypes = () => {
    return Array.from(modelRegistry.keys());
  };

  /**
   * Get configuration for a specific model type
   * @param {string} modelType - Model type identifier
   * @returns {Object} Model configuration
   * @throws {Error} If model is not registered
   */
  export const getModelConfig = (modelType) => {
    const normalizedType = modelType?.toLowerCase();
    const model = modelRegistry.get(normalizedType);
    
    if (!model) {
      const availableModels = getRegisteredModelTypes().join(', ');
      throw new Error(
        `Model '${modelType}' is not registered. Available models: ${availableModels || 'none'}. ` +
        `Use registerModel() to add new models.`
      );
    }
    
    return model.config;
  };

  /**
   * Get metadata for a specific model type
   * @param {string} modelType - Model type identifier
   * @returns {Object} Model metadata
   */
  export const getModelMetadata = (modelType) => {
    const normalizedType = modelType?.toLowerCase();
    const model = modelRegistry.get(normalizedType);
    
    if (!model) {
      // Return default metadata if model not found
      return {
        name: normalizedType || 'Unknown',
        provider: 'Unknown',
        keypoints: 0,
        has3D: false,
        hasWorldLandmarks: false,
        description: `Model '${modelType}' is not registered`,
      };
    }
    
    return model.metadata;
  };

  /**
   * Get factory function for a model (if registered)
   * @param {string} modelType - Model type identifier
   * @returns {Function|null} Factory function or null
   */
  export const getModelFactoryFunction = (modelType) => {
    const normalizedType = modelType?.toLowerCase();
    const model = modelRegistry.get(normalizedType);
    return model?.factoryFunction || null;
  };

  /**
   * Get handler function for a model (if registered)
   * @param {string} modelType - Model type identifier
   * @returns {Function|null} Handler function or null
   */
  export const getModelHandlerFunction = (modelType) => {
    const normalizedType = modelType?.toLowerCase();
    const model = modelRegistry.get(normalizedType);
    return model?.handlerFunction || null;
  };

  /**
   * Check if a model is registered
   * @param {string} modelType - Model type identifier
   * @returns {boolean} True if model is registered
   */
  export const isModelRegistered = (modelType) => {
    return modelRegistry.has(modelType?.toLowerCase());
  };

  // Default model selection
  export const DEFAULT_MODEL = 'blazepose';

  const MEDIAPIPE_HOLISTIC = {
    modelType: 'holistic',
    holisticPath: '/models/holistic', // Path to holistic directory for WASM and assets
    modelComplexity: 1, // 0 = Lite, 1 = Full, 2 = Heavy
    smoothLandmarks: true,
    enableSegmentation: false,
    refineFaceLandmarks: false,
    minPoseDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
    useWorker: false
  };

  // BlazePose Configuration (MediaPipe)
  const BLAZEPOSE_CONFIG = {
    modelType: 'blazepose',
    // Using lite model for best performance with minimal jitter
    // modelAssetPath: '/models/pose_landmarker_lite.task',
    // Heavy model (slower, more accurate) - uncomment if needed
    modelAssetPath: '/models/pose_landmarker_heavy.task',
    wasmPath: '/wasm',
    delegate: 'GPU', // WebGPU
    runningMode: 'VIDEO',
    numPoses: 1,
    numHands: 2,
    // Maximum confidence thresholds for zero jitter - only accept very confident detections
    // Higher values = more stable, less fluctuations, zero jitter
    minPoseDetectionConfidence: 0.35, // Very high = only accept highly confident detections
    minPosePresenceConfidence: 0.3, // Very high = stable tracking, no flickering
    minTrackingConfidence: 0.3, // Very high = smooth tracking between frames, zero jumps
    // Web Worker configuration
    // Note: Worker support requires webpack configuration to bundle MediaPipe
    // For now, default to false (main thread) until proper worker setup is configured
    useWorker: false, // Set to true to use Web Worker (requires webpack worker-loader or similar)
  };

  // MoveNet Lightning Configuration (TensorFlow.js)
  const MOVENET_CONFIG = {
    modelType: 'movenet',
    modelUrl: '/models/movenet/model.json', // MoveNet Lightning v4 - local model
    wasmPath: '/wasm', // Not used by MoveNet, but kept for consistency
    delegate: 'GPU', // Not used by MoveNet, but kept for consistency
    runningMode: 'VIDEO', // Not used by MoveNet, but kept for consistency
    numPoses: 1,
    // MoveNet confidence thresholds
    minPoseScore: 0.25, // Minimum confidence for pose detection
    minKeypointScore: 0.3, // Minimum confidence for individual keypoints
  };

  // Register default models
  registerModel('blazepose', BLAZEPOSE_CONFIG, {
    name: 'BlazePose GHUM',
    provider: 'MediaPipe',
    keypoints: 33,
    has3D: true,
    hasWorldLandmarks: true,
    description: 'High accuracy 3D pose estimation with 33 keypoints',
  });

  registerModel('movenet', MOVENET_CONFIG, {
    name: 'MoveNet Lightning',
    provider: 'TensorFlow.js',
    keypoints: 17,
    has3D: false,
    hasWorldLandmarks: false,
    description: 'Fast 2D pose estimation with 17 keypoints',
  });

  registerModel('holistic', MEDIAPIPE_HOLISTIC, {
    name: 'MediaPipe Holistic',
    provider: 'MediaPipe',
    keypoints: 543, // 33 pose + 468 face + 21 left hand + 21 right hand
    has3D: true,
    hasWorldLandmarks: true,
    description: 'MediaPipe Holistic model for full body pose estimation with face and hands',
  });


  // Unified POSE_CONFIG - will be set based on selected model
  export const POSE_CONFIG = BLAZEPOSE_CONFIG;

  export const VIDEO_CONFIG = {
    // High resolution for better pose detection accuracy
    width: 640,
    height: 480, // 720p HD resolution
    frameRate: 60, // Target 60 FPS
  };

  // Available resolution presets
  export const RESOLUTION_PRESETS = [
    { label: '320x240', width: 320, height: 240 },
    { label: '640x480', width: 640, height: 480 },
  ];

  // Default resolution
  export const DEFAULT_RESOLUTION = RESOLUTION_PRESETS[1]; // 640x480

  /**
   * Get resolution config by label
   * @param {string} label - Resolution label (e.g., '640x480 (VGA)')
   * @returns {Object} Resolution config with width and height
   */
  export const getResolutionConfig = (label) => {
    return RESOLUTION_PRESETS.find(preset => preset.label === label) || DEFAULT_RESOLUTION;
  };

  export const PERFORMANCE_CONFIG = {
    // GAME MODE: Process EVERY frame - no skipping for maximum jump detection accuracy
    // Frame skipping: process pose detection every N frames (1 = every frame, 2 = every other frame)
    // Higher values = better FPS but less frequent pose updates
    poseDetectionInterval: 1, // Process EVERY frame - no skipping
    // DISABLED: Adaptive frame skipping - we want to process every frame
    enableAdaptiveFrameSkipping: false, // Disabled to process all frames
    // GAME MODE: Accept lower FPS to ensure every frame is processed
    // Minimum FPS threshold - system will adapt if FPS drops below this (but we disabled adaptive skipping)
    minFPS: 30, // Accept lower FPS to prioritize processing every frame
    // Target FPS
    targetFPS: 90,
    // FPS check interval (ms) - how often to check and adapt (not used when adaptive skipping is disabled)
    fpsCheckInterval: 1000,
    // Maximum frame skip interval (safety limit) - not used when adaptive skipping is disabled
    maxFrameSkipInterval: 1, // Set to 1 (no skipping) since we disabled adaptive skipping
    // Aggressive mode: if FPS drops below this, skip more aggressively (not used when disabled)
    aggressiveThreshold: 20, // Not used but kept for reference
  };

  export const FPS_CONFIG = {
    updateInterval: 1000, // Update FPS every 1 second
  };

  export const SMOOTHING_CONFIG = {
    method: 'kalman', // Kalman filter for angles - best for jitter elimination
    alpha: 0.4, // Lower alpha = more smoothing, less jitter
    landmarkSmoothing: 0.9, // Higher = less smoothing, more responsive (reduced from 0.75 for lower latency)
    landmarkSmoothingMethod: 'ema', // Use EMA for landmarks - faster and lower latency than Kalman
    enabled: true,
    // Kalman filter tuning for maximum smoothness and zero jitter
    kalmanProcessNoise: 0.01, // Lower = smoother, less responsive to noise (eliminates jitter)
    kalmanMeasurementNoise: 0.25, // Higher = trust measurements less, smooth more (reduces jitter)
    // Separate Kalman parameters for angles - optimized for stability
    kalmanAngleProcessNoise: 0.0001, // Very low = very smooth angles, no jitter
    kalmanAngleMeasurementNoise: 0.5, // Higher = more smoothing, eliminates angle jitter
  };

  export const RENDERER_CONFIG = {
    // Rendering style
    showSkeleton: true, // Draw skeleton connections
    showKeypoints: true, // Draw keypoint circles
    showLabels: false, // Show joint labels (for debugging)
    
    // Colors
    // skeletonColor: '#00ff00', // Green skeleton lines
    // keypointColor: '#ff0000', // Red keypoint circles

    // skeletonColor: '#00E676',
    // keypointColor: '#FF3D00',
    skeletonColor: '#00E676',   // Neon green (best for skeleton)
    keypointColor: '#FF3D00',   // Vivid orange-red (best for points)

    
    // Sizing
    keypointRadius: 4, // Radius of keypoint circles in pixels
    lineWidth: 2, // Width of skeleton lines in pixels
    
    // Visibility threshold
    minVisibility: 0.3, // Minimum visibility score to render a joint (0-1) - lowered to show more joints
    
    // Enable/disable rendering
    enabled: true, // Set to false to disable pose rendering
  };

