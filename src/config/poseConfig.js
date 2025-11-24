// Multi-Model Pose Detection Configuration
// Extensible model registry system - add as many models as you want!

import { model } from "@tensorflow/tfjs";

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
 * @param {Function} modelClass - Model class constructor (extends BasePoseModel)
 * @param {Function} handlerFactory - Optional factory function to create model-specific handlers
 * @param {Function} drawingHandler - Optional function for model-specific drawing
 */
export const registerModel = (modelType, config, metadata, modelClass, handlerFactory = null, drawingHandler = null) => {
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
    modelClass,
    handlerFactory,
    drawingHandler,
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
 * Get model class for a model (if registered)
 * @param {string} modelType - Model type identifier
 * @returns {Function|null} Model class constructor or null
 */
export const getModelClass = (modelType) => {
  const normalizedType = modelType?.toLowerCase();
  const model = modelRegistry.get(normalizedType);
  return model?.modelClass || null;
};

/**
 * Get handler factory for a model (if registered)
 * @param {string} modelType - Model type identifier
 * @returns {Function|null} Handler factory function or null
 */
export const getModelHandlerFactory = (modelType) => {
  const normalizedType = modelType?.toLowerCase();
  const model = modelRegistry.get(normalizedType);
  return model?.handlerFactory || null;
};

/**
 * Get drawing handler for a model (if registered)
 * @param {string} modelType - Model type identifier
 * @returns {Function|null} Drawing handler function or null
 */
export const getModelDrawingHandler = (modelType) => {
  const normalizedType = modelType?.toLowerCase();
  const model = modelRegistry.get(normalizedType);
  return model?.drawingHandler || null;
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

// BlazePose Configuration (MediaPipe)
export const BLAZEPOSE_CONFIG = {
  modelType: 'blazepose',
  modelAssetPath: '/models/pose_landmarker_heavy.task',
  wasmPath: '/wasm',
  delegate: 'GPU',
  runningMode: 'VIDEO',
  numPoses: 1,
  minPoseDetectionConfidence: 0.85,
  minPosePresenceConfidence: 0.9,
  minTrackingConfidence: 0.9,
  useWorker: false,
};

// MoveNet Lightning Configuration (TensorFlow.js)
export const MOVENET_CONFIG = {
  modelType: 'movenet',
  modelUrl: '/models/movenet/model.json',
  wasmPath: '/wasm',
  delegate: 'GPU',
  runningMode: 'VIDEO',
  numPoses: 1,
  minPoseScore: 0.25,
  minKeypointScore: 0.3,
};


export const BLAZEPOSE_LITE = {
  modelType: 'blazepose_lite',
  modelAssetPath: '/models/pose_landmarker_lite.task',
  wasmPath: '/wasm',
  delegate: 'GPU',
  runningMode: 'VIDEO',
  numPoses: 1,
  minPoseDetectionConfidence: 0.5,
  minPosePresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
  useWorker: false,
};

export const BLAZEPOSE_FACE_CONFIG = {
  modelType: 'blazepose_face',
  blazeFacePath: '/models/blaze_face', // Path to blaze_face directory for WASM and assets
  // BlazeFace only supports: modelSelection (0=short-range, 1=full-range) and minDetectionConfidence
  // These options are set directly in the model class, not via config
};

// MediaPipe Holistic Configuration
export const MEDIAPIPE_HOLISTIC_CONFIG = {
  modelType: 'holistic',
  holisticPath: '/models/holistic', // Path to holistic directory for WASM and assets
  modelComplexity: 1, // 0 = Lite, 1 = Full, 2 = Heavy
  smoothLandmarks: true,
  enableSegmentation: false,
  refineFaceLandmarks: false,
  minPoseDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5,
  useWorker: false,
};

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
  { label: '320x240 (QVGA)', width: 320, height: 240 },
  { label: '640x480 (VGA)', width: 640, height: 480 },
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
  targetFPS: 60,
  // FPS check interval (ms) - how often to check and adapt (not used when adaptive skipping is disabled)
  fpsCheckInterval: 2000,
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
  // Option to disable landmark smoothing for drawing (for maximum responsiveness)
  smoothLandmarksForDrawing: false, // Set to false to draw raw landmarks immediately
};

export const SKETCH_CONFIG = {
  connectionColor: '#00E5FF', // Electric cyan for pose skeleton connections - maximum visibility on any background
  connectionWidth: 2.5, // Slightly thicker lines for better visibility
  landmarkColor: '#FFD700', // Bright gold/yellow for pose landmarks/joints - highly visible and professional
  landmarkRadius: 4, // Slightly larger radius for better visibility
  landmarkStrokeColor: '#000000', // Black outline for landmarks to ensure visibility on light backgrounds
  landmarkStrokeWidth: 1, // Outline width for landmarks
};

