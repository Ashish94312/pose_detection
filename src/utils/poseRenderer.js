/**
 * Modular Pose Sketch Renderer
 * Extensible rendering system that works with any pose detection model
 * without requiring major code changes when adding new models.
 */

/**
 * Base class for pose renderers
 * Extend this to create model-specific renderers
 */
export class BasePoseRenderer {
  constructor(config = {}) {
    this.config = {
      // Rendering style
      showSkeleton: config.showSkeleton !== false,
      showKeypoints: config.showKeypoints !== false,
      showLabels: config.showLabels || false,
      
      // Colors
      skeletonColor: config.skeletonColor || '#00E676',
      keypointColor: config.keypointColor || '#FF3D00',
      keypointRadius: config.keypointRadius || 4,
      
      // Visibility threshold
      minVisibility: config.minVisibility || 0.5,
      
      // Line width
      lineWidth: config.lineWidth || 2,
      
      // Custom styling
      ...config,
    };
    
    // Define skeleton connections (to be overridden by subclasses)
    this.connections = [];
    
    // Define keypoint names (to be overridden by subclasses)
    this.keypointNames = [];
  }

  /**
   * Render pose data on canvas
   * @param {CanvasRenderingContext2D} ctx - Canvas context
   * @param {Object} poseData - Standardized pose data from poseSchema
   * @param {number} canvasWidth - Canvas width
   * @param {number} canvasHeight - Canvas height
   */
  render(ctx, poseData, canvasWidth, canvasHeight) {
    if (!ctx) {
      console.error('[poseRenderer] No canvas context provided');
      return;
    }

    if (!poseData || !poseData.joints) {
      if (process.env.NODE_ENV === 'development') {
        console.warn('[poseRenderer] No pose data or joints to render', { 
          hasPoseData: !!poseData, 
          hasJoints: !!(poseData && poseData.joints) 
        });
      }
      return;
    }

    const joints = poseData.joints;
    
    // Validate canvas dimensions
    if (!canvasWidth || !canvasHeight || canvasWidth <= 0 || canvasHeight <= 0) {
      console.error('[poseRenderer] Invalid canvas dimensions', { canvasWidth, canvasHeight });
      return;
    }
    
    
    // Save context state
    ctx.save();
    
    // Ensure we're drawing on top (not clearing)
    ctx.globalCompositeOperation = 'source-over';
    
    // Draw skeleton connections
    if (this.config.showSkeleton) {
      this.drawSkeleton(ctx, joints, canvasWidth, canvasHeight);
    }
    
    // Draw keypoints
    if (this.config.showKeypoints) {
      this.drawKeypoints(ctx, joints, canvasWidth, canvasHeight);
    }
    
    // Restore context state
    ctx.restore();
  }

  /**
   * Draw skeleton connections
   * @param {CanvasRenderingContext2D} ctx - Canvas context
   * @param {Object} joints - Joint positions
   * @param {number} canvasWidth - Canvas width
   * @param {number} canvasHeight - Canvas height
   */
  drawSkeleton(ctx, joints, canvasWidth, canvasHeight) {
    if (!joints || Object.keys(joints).length === 0) {
      return;
    }

    ctx.strokeStyle = this.config.skeletonColor;
    ctx.lineWidth = this.config.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let drawnConnections = 0;
    for (const connection of this.connections) {
      const [startJoint, endJoint] = connection;
      const start = joints[startJoint];
      const end = joints[endJoint];

      if (!start || !end) {
        continue;
      }

      if (!this.isJointVisible(start) || !this.isJointVisible(end)) {
        continue;
      }

      // Convert normalized coordinates (0-1) to pixel coordinates
      // Pose schema always uses normalized coordinates
      const startX = start.x * canvasWidth;
      const startY = start.y * canvasHeight;
      const endX = end.x * canvasWidth;
      const endY = end.y * canvasHeight;

      // Validate coordinates are numbers
      if (isNaN(startX) || isNaN(startY) || isNaN(endX) || isNaN(endY)) {
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      drawnConnections++;
    }

  }

  /**
   * Draw keypoints
   * @param {CanvasRenderingContext2D} ctx - Canvas context
   * @param {Object} joints - Joint positions
   * @param {number} canvasWidth - Canvas width
   * @param {number} canvasHeight - Canvas height
   */
  drawKeypoints(ctx, joints, canvasWidth, canvasHeight) {
    if (!joints || Object.keys(joints).length === 0) {
      return;
    }

    let drawnKeypoints = 0;
    for (const [jointName, joint] of Object.entries(joints)) {
      if (!joint) {
        continue;
      }

      if (!this.isJointVisible(joint)) {
        continue;
      }

      // Convert normalized coordinates (0-1) to pixel coordinates
      // Pose schema always uses normalized coordinates
      const x = joint.x * canvasWidth;
      const y = joint.y * canvasHeight;

      // Validate coordinates are numbers
      if (isNaN(x) || isNaN(y)) {
        continue;
      }

      // Draw keypoint circle
      ctx.fillStyle = this.config.keypointColor;
      ctx.beginPath();
      ctx.arc(x, y, this.config.keypointRadius, 0, 2 * Math.PI);
      ctx.fill();

      // Draw label if enabled
      if (this.config.showLabels) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '10px Arial';
        ctx.fillText(jointName, x + 6, y - 6);
      }
      drawnKeypoints++;
    }

  }

  /**
   * Check if joint is visible
   * @param {Object} joint - Joint data
   * @returns {boolean} True if joint is visible
   */
  isJointVisible(joint) {
    if (!joint) return false;
    
    // Joint is visible if:
    // 1. It exists
    // 2. It has valid x, y coordinates (not null/undefined, but 0 is valid)
    // 3. Visibility is either undefined (assume visible) or >= minVisibility
    // 4. visible property is not explicitly false
    
    // Check if x and y are numbers (including 0)
    const hasValidCoords = typeof joint.x === 'number' && 
                          typeof joint.y === 'number' &&
                          !isNaN(joint.x) && 
                          !isNaN(joint.y);
    if (!hasValidCoords) return false;
    
    // If visibility is undefined, assume visible (for backward compatibility)
    if (joint.visibility === undefined) {
      // If visible property is explicitly set, use it
      if (joint.visible !== undefined) {
        return joint.visible !== false;
      }
      // Otherwise assume visible if coordinates are valid
      return true;
    }
    
    // Check visibility threshold
    return joint.visibility >= this.config.minVisibility;
  }

  /**
   * Update renderer configuration
   * @param {Object} newConfig - New configuration options
   */
  updateConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
  }
}

/**
 * BlazePose renderer (33 keypoints)
 * Uses BlazePose skeleton structure
 */
export class BlazePoseRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    
    // BlazePose skeleton connections - complete 33-point skeleton
    this.connections = [
      // Face connections
      ['nose', 'leftEyeInner'],
      ['nose', 'rightEyeInner'],
      ['leftEyeInner', 'leftEye'],
      ['leftEye', 'leftEyeOuter'],
      ['rightEyeInner', 'rightEye'],
      ['rightEye', 'rightEyeOuter'],
      ['leftEyeOuter', 'leftEar'],
      ['rightEyeOuter', 'rightEar'],
      ['mouthLeft', 'nose'],
      ['mouthRight', 'nose'],
      
      // Face to torso
      ['nose', 'leftShoulder'],
      ['nose', 'rightShoulder'],
      
      // Upper body - left arm
      ['leftShoulder', 'leftElbow'],
      ['leftElbow', 'leftWrist'],
      ['leftWrist', 'leftThumb'],
      ['leftWrist', 'leftIndex'],
      ['leftWrist', 'leftPinky'],
      ['leftThumb', 'leftIndex'],
      ['leftIndex', 'leftPinky'],
      
      // Upper body - right arm
      ['rightShoulder', 'rightElbow'],
      ['rightElbow', 'rightWrist'],
      ['rightWrist', 'rightThumb'],
      ['rightWrist', 'rightIndex'],
      ['rightWrist', 'rightPinky'],
      ['rightThumb', 'rightIndex'],
      ['rightIndex', 'rightPinky'],
      
      // Torso
      ['leftShoulder', 'rightShoulder'],
      ['leftShoulder', 'leftHip'],
      ['rightShoulder', 'rightHip'],
      ['leftHip', 'rightHip'],
      
      // Lower body - left leg
      ['leftHip', 'leftKnee'],
      ['leftKnee', 'leftAnkle'],
      ['leftAnkle', 'leftHeel'],
      ['leftAnkle', 'leftFootIndex'],
      ['leftHeel', 'leftFootIndex'],
      
      // Lower body - right leg
      ['rightHip', 'rightKnee'],
      ['rightKnee', 'rightAnkle'],
      ['rightAnkle', 'rightHeel'],
      ['rightAnkle', 'rightFootIndex'],
      ['rightHeel', 'rightFootIndex'],
    ];
  }
}

/**
 * MoveNet renderer (17 keypoints)
 * Uses MoveNet skeleton structure
 */
export class MoveNetRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    
    // MoveNet skeleton connections
    this.connections = [
      // Face
      ['nose', 'leftEye'],
      ['nose', 'rightEye'],
      ['leftEye', 'leftEar'],
      ['rightEye', 'rightEar'],
      
      // Upper body - left arm
      ['leftShoulder', 'leftElbow'],
      ['leftElbow', 'leftWrist'],
      
      // Upper body - right arm
      ['rightShoulder', 'rightElbow'],
      ['rightElbow', 'rightWrist'],
      
      // Torso
      ['leftShoulder', 'rightShoulder'],
      ['leftShoulder', 'leftHip'],
      ['rightShoulder', 'rightHip'],
      ['leftHip', 'rightHip'],
      
      // Lower body - left leg
      ['leftHip', 'leftKnee'],
      ['leftKnee', 'leftAnkle'],
      
      // Lower body - right leg
      ['rightHip', 'rightKnee'],
      ['rightKnee', 'rightAnkle'],
    ];
  }
}

/**
 * Holistic renderer (33 pose + 468 face + 21 left hand + 21 right hand = 543 keypoints)
 * Extends BlazePoseRenderer and adds face and hand rendering
 */
export class HolisticRenderer extends BlazePoseRenderer {
  constructor(config = {}) {
    super(config);
    
    // Holistic uses the same pose skeleton as BlazePose
    // Add hand connections to existing pose connections
    this.handConnections = [
      // Left hand connections
      ['leftHandWrist', 'leftHandThumbCMC'],
      ['leftHandThumbCMC', 'leftHandThumbMCP'],
      ['leftHandThumbMCP', 'leftHandThumbIP'],
      ['leftHandThumbIP', 'leftHandThumbTip'],
      ['leftHandWrist', 'leftHandIndexMCP'],
      ['leftHandIndexMCP', 'leftHandIndexPIP'],
      ['leftHandIndexPIP', 'leftHandIndexDIP'],
      ['leftHandIndexDIP', 'leftHandIndexTip'],
      ['leftHandWrist', 'leftHandMiddleMCP'],
      ['leftHandMiddleMCP', 'leftHandMiddlePIP'],
      ['leftHandMiddlePIP', 'leftHandMiddleDIP'],
      ['leftHandMiddleDIP', 'leftHandMiddleTip'],
      ['leftHandWrist', 'leftHandRingMCP'],
      ['leftHandRingMCP', 'leftHandRingPIP'],
      ['leftHandRingPIP', 'leftHandRingDIP'],
      ['leftHandRingDIP', 'leftHandRingTip'],
      ['leftHandWrist', 'leftHandPinkyMCP'],
      ['leftHandPinkyMCP', 'leftHandPinkyPIP'],
      ['leftHandPinkyPIP', 'leftHandPinkyDIP'],
      ['leftHandPinkyDIP', 'leftHandPinkyTip'],
      
      // Right hand connections
      ['rightHandWrist', 'rightHandThumbCMC'],
      ['rightHandThumbCMC', 'rightHandThumbMCP'],
      ['rightHandThumbMCP', 'rightHandThumbIP'],
      ['rightHandThumbIP', 'rightHandThumbTip'],
      ['rightHandWrist', 'rightHandIndexMCP'],
      ['rightHandIndexMCP', 'rightHandIndexPIP'],
      ['rightHandIndexPIP', 'rightHandIndexDIP'],
      ['rightHandIndexDIP', 'rightHandIndexTip'],
      ['rightHandWrist', 'rightHandMiddleMCP'],
      ['rightHandMiddleMCP', 'rightHandMiddlePIP'],
      ['rightHandMiddlePIP', 'rightHandMiddleDIP'],
      ['rightHandMiddleDIP', 'rightHandMiddleTip'],
      ['rightHandWrist', 'rightHandRingMCP'],
      ['rightHandRingMCP', 'rightHandRingPIP'],
      ['rightHandRingPIP', 'rightHandRingDIP'],
      ['rightHandRingDIP', 'rightHandRingTip'],
      ['rightHandWrist', 'rightHandPinkyMCP'],
      ['rightHandPinkyMCP', 'rightHandPinkyPIP'],
      ['rightHandPinkyPIP', 'rightHandPinkyDIP'],
      ['rightHandPinkyDIP', 'rightHandPinkyTip'],
    ];
    
    // Connect hands to wrists
    this.handToPoseConnections = [
      ['leftWrist', 'leftHandWrist'],
      ['rightWrist', 'rightHandWrist'],
    ];
  }

  /**
   * Override drawSkeleton to exclude face connections and include hands
   */
  drawSkeleton(ctx, joints, canvasWidth, canvasHeight) {
    if (!joints || Object.keys(joints).length === 0) {
      return;
    }

    // Face joints to exclude from pose skeleton
    const faceJoints = ['nose', 'leftEyeInner', 'leftEye', 'leftEyeOuter', 
                        'rightEyeInner', 'rightEye', 'rightEyeOuter',
                        'leftEar', 'rightEar', 'mouthLeft', 'mouthRight'];
    
    // Filter out face connections, keep only body connections
    const bodyConnections = this.connections.filter(([start, end]) => 
      !faceJoints.includes(start) && !faceJoints.includes(end)
    );

    // Set up drawing style
    ctx.strokeStyle = this.config.skeletonColor;
    ctx.lineWidth = this.config.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Helper function to draw a connection
    const drawConnection = (startJoint, endJoint) => {
      const start = joints[startJoint];
      const end = joints[endJoint];
      if (!start || !end || !this.isJointVisible(start) || !this.isJointVisible(end)) {
        return;
      }

      const startX = start.x * canvasWidth;
      const startY = start.y * canvasHeight;
      const endX = end.x * canvasWidth;
      const endY = end.y * canvasHeight;

      if (isNaN(startX) || isNaN(startY) || isNaN(endX) || isNaN(endY)) {
        return;
      }

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    };

    // Draw body skeleton (excluding face), hands, and hand-to-pose connections
    [...bodyConnections, ...this.handConnections, ...this.handToPoseConnections]
      .forEach(([start, end]) => drawConnection(start, end));
  }

  /**
   * Override drawKeypoints to include face points
   */
  drawKeypoints(ctx, joints, canvasWidth, canvasHeight) {
    // Draw pose and hand keypoints (excluding faceLandmarks array)
    const jointsWithoutFace = { ...joints };
    delete jointsWithoutFace.faceLandmarks;
    
    // Draw regular keypoints
    for (const [jointName, joint] of Object.entries(jointsWithoutFace)) {
      if (!joint || !this.isJointVisible(joint)) continue;

      const x = joint.x * canvasWidth;
      const y = joint.y * canvasHeight;
      if (isNaN(x) || isNaN(y)) continue;

      ctx.fillStyle = this.config.keypointColor;
      ctx.beginPath();
      ctx.arc(x, y, this.config.keypointRadius, 0, 2 * Math.PI);
      ctx.fill();
    }

    // Draw face points only (smaller, no connections)
    if (joints.faceLandmarks && Array.isArray(joints.faceLandmarks)) {
      ctx.fillStyle = this.config.keypointColor;
      for (const point of joints.faceLandmarks) {
        if (!point || !this.isJointVisible(point)) continue;

        const x = point.x * canvasWidth;
        const y = point.y * canvasHeight;
        if (isNaN(x) || isNaN(y)) continue;

        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }
}

/**
 * Renderer Registry
 * Similar to model registry - allows registering custom renderers
 */
const rendererRegistry = new Map();

/**
 * Register a pose renderer
 * @param {string} modelType - Model type identifier (e.g., 'blazepose', 'movenet')
 * @param {Function} rendererFactory - Factory function that creates a renderer instance
 * @param {Object} defaultConfig - Default configuration for this renderer
 */
export const registerRenderer = (modelType, rendererFactory, defaultConfig = {}) => {
  const normalizedType = modelType.toLowerCase();
  
  if (rendererRegistry.has(normalizedType)) {
    console.warn(`Renderer for '${normalizedType}' is already registered. Overwriting...`);
  }
  
  rendererRegistry.set(normalizedType, {
    modelType: normalizedType,
    factory: rendererFactory,
    defaultConfig,
  });
  
  console.log(`✓ Registered renderer: ${normalizedType}`);
};

/**
 * Get renderer for a model type
 * @param {string} modelType - Model type identifier
 * @param {Object} config - Optional configuration override
 * @returns {BasePoseRenderer} Renderer instance
 */
export const getRenderer = (modelType, config = {}) => {
  const normalizedType = modelType?.toLowerCase();
  const registryEntry = rendererRegistry.get(normalizedType);
  
  if (!registryEntry) {
    return createDefaultRenderer(modelType, config);
  }
  
  const mergedConfig = { ...registryEntry.defaultConfig, ...config };
  return registryEntry.factory(mergedConfig);
};

/**
 * Create default renderer based on model metadata
 * @param {string} modelType - Model type identifier
 * @param {Object} config - Configuration
 * @returns {BasePoseRenderer} Renderer instance
 */
const createDefaultRenderer = (modelType, config) => {
  // Try to infer renderer from model type
  if (modelType === 'movenet' || modelType === 'movenet-lightning') {
    return new MoveNetRenderer(config);
  } else if (modelType === 'holistic') {
    return new HolisticRenderer(config);
  } else {
    // Default to BlazePose renderer (most common)
    return new BlazePoseRenderer(config);
  }
};

/**
 * Check if renderer is registered
 * @param {string} modelType - Model type identifier
 * @returns {boolean} True if renderer is registered
 */
export const isRendererRegistered = (modelType) => {
  return rendererRegistry.has(modelType?.toLowerCase());
};

/**
 * Get all registered renderer types
 * @returns {Array<string>} Array of registered renderer types
 */
export const getRegisteredRendererTypes = () => {
  return Array.from(rendererRegistry.keys());
};

// Register default renderers
registerRenderer('blazepose', (config) => new BlazePoseRenderer(config), {
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
});

registerRenderer('movenet', (config) => new MoveNetRenderer(config), {
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
});

registerRenderer('holistic', (config) => new HolisticRenderer(config), {
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
});

