/**
 * Schema for pose data structure
 * Contains joints, angles, orientations, and metadata
 */

/**
 * Check if we have minimum valid data to publish
 * @param {Array} landmarks - Pose landmarks
 * @param {Object} angles - Joint angles (optional)
 * @returns {boolean} True if we have enough valid data
 */
const hasValidPoseData = (landmarks, angles) => {
  if (!landmarks) return false;
  
  // Support multiple landmark counts:
  // - MoveNet: 17 keypoints
  // - BlazePose: 33 keypoints
  // - Holistic: 543 keypoints (33 pose + 468 face + 21 left hand + 21 right hand)
  const landmarkCount = landmarks.length;
  const isMoveNet = landmarkCount === 17;
  const isHolistic = landmarkCount === 543;
  
  // Must have at least 17 landmarks (MoveNet minimum)
  // For Holistic, we need at least 33 pose landmarks (first 33 indices)
  if (isHolistic) {
    if (landmarkCount < 33) return false;
  } else {
    if (landmarkCount < 17) return false;
  }
  
  // For Holistic, we only need the first 33 pose landmarks to be valid
  // For other models, use the full landmark array
  const poseLandmarks = isHolistic ? landmarks.slice(0, 33) : landmarks;
  
  // Check if we have at least some key visible landmarks
  // Different indices for MoveNet (17) vs BlazePose/Holistic (33)
  // MoveNet has lower confidence scores, so use lower threshold (0.25) for MoveNet
  // BlazePose/Holistic have higher confidence, so use higher threshold (0.5)
  const visibilityThreshold = isMoveNet ? 0.25 : 0.5;
  const keyIndices = isMoveNet ? [5, 6, 11, 12] : [11, 12, 23, 24]; // shoulders and hips
  const hasKeyLandmarks = keyIndices.some(idx => {
    const landmark = poseLandmarks[idx];
    return landmark && 
           landmark.visibility !== undefined && 
           landmark.visibility >= visibilityThreshold;
  });
  
  // If we have key landmarks, that's enough (jump detector only needs joints)
  // Angles are optional - they're nice to have but not required
  if (hasKeyLandmarks) return true;
  
  // Fallback: check if we have valid angles (for backward compatibility)
  const hasValidAngles = angles && Object.values(angles).some(angle => angle !== null);
  
  return hasValidAngles;
};

/**
 * Create standardized pose data structure
 * Only creates data if we have valid, visible landmarks
 * @param {Array} landmarks - Pose landmarks array
 * @param {Object} angles - Joint angles object
 * @param {Object} orientations - Segment orientations object
 * @param {number} timestamp - Timestamp in milliseconds
 * @param {number} fps - Current FPS
 * @param {Object} modelMetadata - Model metadata (optional)
 * @returns {Object|null} Structured pose data or null if invalid
 */
export const createPoseData = (landmarks, angles, orientations, timestamp, fps, modelMetadata = null) => {
  // Validate that we have minimum valid data
  if (!hasValidPoseData(landmarks, angles)) {
    return null;
  }
  
  // Determine model info from metadata or landmarks
  const landmarkCount = landmarks.length;
  const isMoveNet = landmarkCount === 17;
  const isHolistic = landmarkCount === 543;
  
  let defaultModelName = 'BlazePose GHUM';
  if (isMoveNet) {
    defaultModelName = 'MoveNet Lightning';
  } else if (isHolistic) {
    defaultModelName = 'MediaPipe Holistic';
  }
  
  const defaultMetadata = {
    model: defaultModelName,
    provider: isMoveNet ? 'TensorFlow.js' : 'MediaPipe',
    keypoints: landmarkCount,
    has3D: !isMoveNet,
    version: '1.0',
  };
  
  const metadata = modelMetadata || defaultMetadata;
  
  return {
    timestamp: timestamp || Date.now(),
    fps: fps || 0,
    metadata: {
      ...metadata,
      frameRate: fps,
    },
    joints: extractJoints(landmarks),
    angles: formatAngles(angles),
    orientations: formatOrientations(orientations),
    actions: detectActions(angles, orientations),
  };
};

/**
 * Extract joint positions from landmarks
 * Supports MoveNet (17 keypoints), BlazePose (33 keypoints), and Holistic (543 keypoints)
 * For Holistic: pose (0-32), face (33-500), leftHand (501-521), rightHand (522-542)
 * @param {Array} landmarks - Pose landmarks
 * @returns {Object} Joint positions
 */
const extractJoints = (landmarks) => {
  if (!landmarks) {
    return null;
  }

  const landmarkCount = landmarks.length;
  const isMoveNet = landmarkCount === 17;
  // Holistic can have 543 landmarks (pose + face + hands) or just pose (33) if face/hands not detected
  // Check if it's Holistic by checking if count is 543 OR if metadata indicates Holistic
  const isHolistic = landmarkCount === 543 || landmarkCount >= 33; // Allow for partial Holistic results
  
  // For Holistic: 
  // - Pose landmarks: indices 0-32 (33 landmarks)
  // - Face landmarks: indices 33-500 (468 landmarks)
  // - Left hand: indices 501-521 (21 landmarks)
  // - Right hand: indices 522-542 (21 landmarks)
  // If we have exactly 33, it's just pose (face/hands not detected yet)
  const poseLandmarks = isHolistic ? landmarks.slice(0, 33).filter(l => l !== null) : landmarks;
  
  // Extract face and hand landmarks - check if we have enough landmarks
  // Even if some are null (not detected), we still want to extract what we have
  let faceLandmarks = null;
  let leftHandLandmarks = null;
  let rightHandLandmarks = null;
  
  if (isHolistic && landmarkCount >= 33) {
    // Extract face landmarks (indices 33-500, but we might have fewer if not all detected)
    if (landmarkCount >= 501) {
      faceLandmarks = landmarks.slice(33, 501).filter(l => l !== null);
    } else if (landmarkCount > 33) {
      // Partial face landmarks (some detected)
      faceLandmarks = landmarks.slice(33).filter(l => l !== null);
    }
    
    // Extract left hand landmarks (indices 501-521)
    if (landmarkCount >= 522) {
      leftHandLandmarks = landmarks.slice(501, 522).filter(l => l !== null);
    }
    
    // Extract right hand landmarks (indices 522-542)
    if (landmarkCount >= 543) {
      rightHandLandmarks = landmarks.slice(522, 543).filter(l => l !== null);
    }
  }
  
  // Debug logging
  if (process.env.NODE_ENV === 'development' && isHolistic) {
    console.log('[poseSchema] Extracting Holistic joints:', {
      landmarkCount,
      poseCount: poseLandmarks.length,
      faceCount: faceLandmarks?.length || 0,
      leftHandCount: leftHandLandmarks?.length || 0,
      rightHandCount: rightHandLandmarks?.length || 0,
    });
  }
  
  // For MoveNet, check if we have enough valid (non-null) landmarks
  // For other models, check total landmark count
  if (isMoveNet) {
    const validMoveNetLandmarks = landmarks.filter(l => l !== null && l !== undefined).length;
    // MoveNet needs at least 5 valid keypoints to form a basic pose
    if (validMoveNetLandmarks < 5) {
      return null;
    }
  } else {
    // Must have at least 17 landmarks for BlazePose/Holistic
    if (poseLandmarks.length < 17) {
      return null;
    }
  }
  
  if (isMoveNet) {
    // MoveNet has 17 keypoints with different indices
    // Some may be null (low confidence), formatLandmark handles that
    return {
      // Face
      nose: formatLandmark(landmarks[0]),
      leftEye: formatLandmark(landmarks[1]),
      rightEye: formatLandmark(landmarks[2]),
      leftEar: formatLandmark(landmarks[3]),
      rightEar: formatLandmark(landmarks[4]),
      
      // Upper body
      leftShoulder: formatLandmark(landmarks[5]),
      rightShoulder: formatLandmark(landmarks[6]),
      leftElbow: formatLandmark(landmarks[7]),
      rightElbow: formatLandmark(landmarks[8]),
      leftWrist: formatLandmark(landmarks[9]),
      rightWrist: formatLandmark(landmarks[10]),
      
      // Lower body
      leftHip: formatLandmark(landmarks[11]),
      rightHip: formatLandmark(landmarks[12]),
      leftKnee: formatLandmark(landmarks[13]),
      rightKnee: formatLandmark(landmarks[14]),
      leftAnkle: formatLandmark(landmarks[15]),
      rightAnkle: formatLandmark(landmarks[16]),
    };
  } else {
    // BlazePose (33) or Holistic (543, using first 33) - same indices
    // Extract all 33 BlazePose keypoints
    return {
      // Face (11 keypoints)
      nose: formatLandmark(poseLandmarks[0]),
      leftEyeInner: formatLandmark(poseLandmarks[1]),
      leftEye: formatLandmark(poseLandmarks[2]),
      leftEyeOuter: formatLandmark(poseLandmarks[3]),
      rightEyeInner: formatLandmark(poseLandmarks[4]),
      rightEye: formatLandmark(poseLandmarks[5]),
      rightEyeOuter: formatLandmark(poseLandmarks[6]),
      leftEar: formatLandmark(poseLandmarks[7]),
      rightEar: formatLandmark(poseLandmarks[8]),
      mouthLeft: formatLandmark(poseLandmarks[9]),
      mouthRight: formatLandmark(poseLandmarks[10]),
      
      // Upper body (12 keypoints)
      leftShoulder: formatLandmark(poseLandmarks[11]),
      rightShoulder: formatLandmark(poseLandmarks[12]),
      leftElbow: formatLandmark(poseLandmarks[13]),
      rightElbow: formatLandmark(poseLandmarks[14]),
      leftWrist: formatLandmark(poseLandmarks[15]),
      rightWrist: formatLandmark(poseLandmarks[16]),
      leftPinky: formatLandmark(poseLandmarks[17]),
      rightPinky: formatLandmark(poseLandmarks[18]),
      leftIndex: formatLandmark(poseLandmarks[19]),
      rightIndex: formatLandmark(poseLandmarks[20]),
      leftThumb: formatLandmark(poseLandmarks[21]),
      rightThumb: formatLandmark(poseLandmarks[22]),
      
      // Lower body (10 keypoints)
      leftHip: formatLandmark(poseLandmarks[23]),
      rightHip: formatLandmark(poseLandmarks[24]),
      leftKnee: formatLandmark(poseLandmarks[25]),
      rightKnee: formatLandmark(poseLandmarks[26]),
      leftAnkle: formatLandmark(poseLandmarks[27]),
      rightAnkle: formatLandmark(poseLandmarks[28]),
      leftHeel: formatLandmark(poseLandmarks[29]),
      rightHeel: formatLandmark(poseLandmarks[30]),
      leftFootIndex: formatLandmark(poseLandmarks[31]),
      rightFootIndex: formatLandmark(poseLandmarks[32]),
      
      // For Holistic, add face and hand landmarks
      ...(isHolistic ? {
        // Face landmarks array (468 keypoints from MediaPipe Face Mesh)
        faceLandmarks: faceLandmarks ? faceLandmarks.map(l => formatLandmark(l)) : null,
        
        // Left hand landmarks (21 keypoints)
        leftHandWrist: leftHandLandmarks ? formatLandmark(leftHandLandmarks[0]) : null,
        leftHandThumbCMC: leftHandLandmarks ? formatLandmark(leftHandLandmarks[1]) : null,
        leftHandThumbMCP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[2]) : null,
        leftHandThumbIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[3]) : null,
        leftHandThumbTip: leftHandLandmarks ? formatLandmark(leftHandLandmarks[4]) : null,
        leftHandIndexMCP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[5]) : null,
        leftHandIndexPIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[6]) : null,
        leftHandIndexDIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[7]) : null,
        leftHandIndexTip: leftHandLandmarks ? formatLandmark(leftHandLandmarks[8]) : null,
        leftHandMiddleMCP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[9]) : null,
        leftHandMiddlePIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[10]) : null,
        leftHandMiddleDIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[11]) : null,
        leftHandMiddleTip: leftHandLandmarks ? formatLandmark(leftHandLandmarks[12]) : null,
        leftHandRingMCP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[13]) : null,
        leftHandRingPIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[14]) : null,
        leftHandRingDIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[15]) : null,
        leftHandRingTip: leftHandLandmarks ? formatLandmark(leftHandLandmarks[16]) : null,
        leftHandPinkyMCP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[17]) : null,
        leftHandPinkyPIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[18]) : null,
        leftHandPinkyDIP: leftHandLandmarks ? formatLandmark(leftHandLandmarks[19]) : null,
        leftHandPinkyTip: leftHandLandmarks ? formatLandmark(leftHandLandmarks[20]) : null,
        
        // Right hand landmarks (21 keypoints)
        rightHandWrist: rightHandLandmarks ? formatLandmark(rightHandLandmarks[0]) : null,
        rightHandThumbCMC: rightHandLandmarks ? formatLandmark(rightHandLandmarks[1]) : null,
        rightHandThumbMCP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[2]) : null,
        rightHandThumbIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[3]) : null,
        rightHandThumbTip: rightHandLandmarks ? formatLandmark(rightHandLandmarks[4]) : null,
        rightHandIndexMCP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[5]) : null,
        rightHandIndexPIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[6]) : null,
        rightHandIndexDIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[7]) : null,
        rightHandIndexTip: rightHandLandmarks ? formatLandmark(rightHandLandmarks[8]) : null,
        rightHandMiddleMCP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[9]) : null,
        rightHandMiddlePIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[10]) : null,
        rightHandMiddleDIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[11]) : null,
        rightHandMiddleTip: rightHandLandmarks ? formatLandmark(rightHandLandmarks[12]) : null,
        rightHandRingMCP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[13]) : null,
        rightHandRingPIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[14]) : null,
        rightHandRingDIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[15]) : null,
        rightHandRingTip: rightHandLandmarks ? formatLandmark(rightHandLandmarks[16]) : null,
        rightHandPinkyMCP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[17]) : null,
        rightHandPinkyPIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[18]) : null,
        rightHandPinkyDIP: rightHandLandmarks ? formatLandmark(rightHandLandmarks[19]) : null,
        rightHandPinkyTip: rightHandLandmarks ? formatLandmark(rightHandLandmarks[20]) : null,
      } : {}),
    };
  }
};

/**
 * Format landmark to include position and visibility
 * @param {Object} landmark - Landmark object
 * @returns {Object|null} Formatted landmark or null if invalid
 */
const formatLandmark = (landmark) => {
  if (!landmark) return null;
  
  const visibility = landmark.visibility !== undefined ? landmark.visibility : 1.0;
  
  return {
    x: landmark.x || 0,
    y: landmark.y || 0,
    z: landmark.z || 0,
    visibility: visibility,
    visible: visibility >= 0.5,
  };
};

/**
 * Format angles object
 * @param {Object} angles - Angles object
 * @returns {Object} Formatted angles
 */
const formatAngles = (angles) => {
  if (!angles) return null;

  return {
    leftArm: {
      shoulder: angles.leftShoulder,
      elbow: angles.leftElbow,
    },
    rightArm: {
      shoulder: angles.rightShoulder,
      elbow: angles.rightElbow,
    },
    leftLeg: {
      hip: angles.leftHip,
      knee: angles.leftKnee,
    },
    rightLeg: {
      hip: angles.rightHip,
      knee: angles.rightKnee,
    },
    torso: angles.torso,
  };
};

/**
 * Format orientations object
 * @param {Object} orientations - Orientations object
 * @returns {Object} Formatted orientations
 */
const formatOrientations = (orientations) => {
  if (!orientations) return null;

  return {
    leftArm: {
      upperArm: orientations.leftUpperArm ? {
        angle: orientations.leftUpperArm.angle,
        magnitude: orientations.leftUpperArm.magnitude,
      } : null,
      forearm: orientations.leftForearm ? {
        angle: orientations.leftForearm.angle,
        magnitude: orientations.leftForearm.magnitude,
      } : null,
    },
    rightArm: {
      upperArm: orientations.rightUpperArm ? {
        angle: orientations.rightUpperArm.angle,
        magnitude: orientations.rightUpperArm.magnitude,
      } : null,
      forearm: orientations.rightForearm ? {
        angle: orientations.rightForearm.angle,
        magnitude: orientations.rightForearm.magnitude,
      } : null,
    },
    leftLeg: {
      thigh: orientations.leftThigh ? {
        angle: orientations.leftThigh.angle,
        magnitude: orientations.leftThigh.magnitude,
      } : null,
      shin: orientations.leftShin ? {
        angle: orientations.leftShin.angle,
        magnitude: orientations.leftShin.magnitude,
      } : null,
    },
    rightLeg: {
      thigh: orientations.rightThigh ? {
        angle: orientations.rightThigh.angle,
        magnitude: orientations.rightThigh.magnitude,
      } : null,
      shin: orientations.rightShin ? {
        angle: orientations.rightShin.angle,
        magnitude: orientations.rightShin.magnitude,
      } : null,
    },
    torso: orientations.torso ? {
      angle: orientations.torso.angle,
      magnitude: orientations.torso.magnitude,
    } : null,
  };
};

/**
 * Detect basic actions from pose data
 * Only uses valid (non-null) angles for detection
 * @param {Object} angles - Joint angles
 * @param {Object} orientations - Segment orientations
 * @returns {Object} Detected actions
 */
const detectActions = (angles, orientations) => {
  if (!angles) {
    return {
      standing: false,
      sitting: false,
      armsRaised: false,
      jumping: false,
    };
  }

  // Only use valid (non-null) angles for detection
  const leftKneeAngle = angles.leftKnee;
  const rightKneeAngle = angles.rightKnee;
  const leftElbowAngle = angles.leftElbow;
  const rightElbowAngle = angles.rightElbow;
  const leftShoulderAngle = angles.leftShoulder;
  const rightShoulderAngle = angles.rightShoulder;

  // Sitting detection: knees bent significantly (only if both knees are visible)
  const sitting = (
    leftKneeAngle !== null && rightKneeAngle !== null &&
    (leftKneeAngle < 120 || rightKneeAngle < 120)
  );

  // Standing detection: knees relatively straight (only if both knees are visible)
  const standing = (
    leftKneeAngle !== null && rightKneeAngle !== null &&
    leftKneeAngle > 150 && rightKneeAngle > 150
  );

  // Arms raised detection: only if relevant angles are visible
  const leftArmRaised = (
    leftElbowAngle !== null && leftShoulderAngle !== null &&
    leftElbowAngle > 90 && leftShoulderAngle < 90
  );
  const rightArmRaised = (
    rightElbowAngle !== null && rightShoulderAngle !== null &&
    rightElbowAngle > 90 && rightShoulderAngle < 90
  );
  const armsRaised = leftArmRaised || rightArmRaised;

  const jumping = false;

  return {
    standing,
    sitting,
    armsRaised,
    jumping,
  };
};

