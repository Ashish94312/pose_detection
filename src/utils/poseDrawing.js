import { SKETCH_CONFIG } from '../config/poseConfig';
import { MOVENET_LANDMARK_INDICES, BLAZEPOSE_LANDMARK_INDICES } from './poseAngles';

// MoveNet Lightning connections (17 keypoints)
// Standard MoveNet skeleton structure
const MOVENET_CONNECTIONS = [
  // Face/Head
  [MOVENET_LANDMARK_INDICES.LEFT_EYE, MOVENET_LANDMARK_INDICES.NOSE],
  [MOVENET_LANDMARK_INDICES.RIGHT_EYE, MOVENET_LANDMARK_INDICES.NOSE],
  [MOVENET_LANDMARK_INDICES.LEFT_EAR, MOVENET_LANDMARK_INDICES.LEFT_EYE],
  [MOVENET_LANDMARK_INDICES.RIGHT_EAR, MOVENET_LANDMARK_INDICES.RIGHT_EYE],
  // Head to shoulders (torso)
  [MOVENET_LANDMARK_INDICES.NOSE, MOVENET_LANDMARK_INDICES.LEFT_SHOULDER],
  [MOVENET_LANDMARK_INDICES.NOSE, MOVENET_LANDMARK_INDICES.RIGHT_SHOULDER],
  // Upper body
  [MOVENET_LANDMARK_INDICES.LEFT_SHOULDER, MOVENET_LANDMARK_INDICES.RIGHT_SHOULDER], // Connect shoulders
  [MOVENET_LANDMARK_INDICES.LEFT_SHOULDER, MOVENET_LANDMARK_INDICES.LEFT_ELBOW],
  [MOVENET_LANDMARK_INDICES.LEFT_ELBOW, MOVENET_LANDMARK_INDICES.LEFT_WRIST],
  [MOVENET_LANDMARK_INDICES.RIGHT_SHOULDER, MOVENET_LANDMARK_INDICES.RIGHT_ELBOW],
  [MOVENET_LANDMARK_INDICES.RIGHT_ELBOW, MOVENET_LANDMARK_INDICES.RIGHT_WRIST],
  // Torso
  [MOVENET_LANDMARK_INDICES.LEFT_SHOULDER, MOVENET_LANDMARK_INDICES.LEFT_HIP],
  [MOVENET_LANDMARK_INDICES.RIGHT_SHOULDER, MOVENET_LANDMARK_INDICES.RIGHT_HIP],
  // Lower body
  [MOVENET_LANDMARK_INDICES.LEFT_HIP, MOVENET_LANDMARK_INDICES.RIGHT_HIP], // Connect hips
  [MOVENET_LANDMARK_INDICES.LEFT_HIP, MOVENET_LANDMARK_INDICES.LEFT_KNEE],
  [MOVENET_LANDMARK_INDICES.LEFT_KNEE, MOVENET_LANDMARK_INDICES.LEFT_ANKLE],
  [MOVENET_LANDMARK_INDICES.RIGHT_HIP, MOVENET_LANDMARK_INDICES.RIGHT_KNEE],
  [MOVENET_LANDMARK_INDICES.RIGHT_KNEE, MOVENET_LANDMARK_INDICES.RIGHT_ANKLE],
];

// BlazePose connections (33 keypoints)
const BLAZEPOSE_CONNECTIONS = [
  // Face
  [10, 9], [9, 0], [0, 1], [1, 2], [2, 3], [3, 7],
  [0, 4], [4, 5], [5, 6], [6, 8],
  // Upper body
  [12, 11], // Connect shoulders
  // [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], // Left arm: shoulder -> elbow -> wrist -> fingers
  // [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], // Right arm: shoulder -> elbow -> wrist -> fingers
  [11, 13], [13, 15], // Left arm: shoulder -> elbow -> wrist (no finger connections)
  [12, 14], [14, 16], // Right arm: shoulder -> elbow -> wrist (no finger connections)
  [12, 24], [11, 23], // Shoulders to hips
  // Lower body
  [24, 26], [26, 28], [28, 30], [28, 32],
  [23, 25], [25, 27], [27, 29], [27, 31],
  // Torso
  [24, 23]
];

// MediaPipe Hand connections (21 landmarks per hand)
// Based on MediaPipe HAND_CONNECTIONS: thumb, index, middle, ring, pinky
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],     // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],     // Index finger
  [5, 9], [9, 10], [10, 11], [11, 12], // Middle finger
  [9, 13], [13, 14], [14, 15], [15, 16], // Ring finger
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20] // Pinky and palm
];

// BlazeFace connections (6 landmarks)
// BlazeFace typically returns 6 key face landmarks
// Typical order: right eye, left eye, nose tip, mouth center, right mouth corner, left mouth corner
// Or: right eye, left eye, nose tip, right ear, left ear, mouth center
const BLAZEFACE_CONNECTIONS = [
  // Connect eyes to nose
  [0, 2], [1, 2], // Right eye to nose, Left eye to nose
  // Connect eyes to mouth
  [0, 3], [1, 3], // Right eye to mouth, Left eye to mouth
  // Connect nose to mouth
  [2, 3], // Nose to mouth center
  // Connect mouth corners (if present)
  [3, 4], [3, 5], // Mouth center to corners
  // Connect eyes
  [0, 1], // Right eye to left eye
];

// MediaPipe Face Mesh connections (468 landmarks)
// Simplified set focusing on key facial features for better performance
// Based on MediaPipe Face Mesh landmark indices
// This is a simplified subset - for full tesselation, use MediaPipe's FACEDETECTION_TESSELATION
const FACE_MESH_CONNECTIONS = [
  // Face oval (outer contour) - key points around face perimeter
  [10, 151], [151, 9], [9, 10], // Forehead center
  [10, 338], [338, 337], [337, 151], // Right side of face
  [9, 107], [107, 55], [55, 65], [65, 52], [52, 53], [53, 46], // Left side of face
  [151, 337], [337, 299], [299, 333], [333, 298], [298, 301], // Right cheek area
  [46, 124], [124, 35], [35, 111], [111, 117], [117, 118], [118, 119], [119, 120], [120, 121], [121, 126], [126, 142], [142, 36], [36, 205], [205, 206], [206, 92], [92, 165], [165, 167], [167, 164], [164, 393], [393, 391], [391, 322], [322, 410], [410, 454], [454, 356], [356, 389], [389, 251], [251, 284], [284, 332], [332, 297], [297, 338], // Face outline continuation
  
  // Left eye outline (key points)
  [33, 7], [7, 163], [163, 144], [144, 145], [145, 153], [153, 154], [154, 155], [155, 133], [133, 173], [173, 157], [157, 158], [158, 159], [159, 160], [160, 161], [161, 246], [246, 33],
  
  // Right eye outline (key points)
  [362, 382], [382, 381], [381, 380], [380, 374], [374, 373], [373, 390], [390, 249], [249, 263], [263, 466], [466, 388], [388, 387], [387, 386], [386, 385], [385, 384], [384, 398], [398, 362],
  
  // Left eyebrow
  [70, 63], [63, 105], [105, 66], [66, 107],
  
  // Right eyebrow
  [276, 283], [283, 282], [282, 295], [295, 285], [285, 336], [336, 296], [296, 334], [334, 293], [293, 300], [300, 276],
  
  // Nose outline (simplified)
  [1, 2], [2, 5], [5, 4], [4, 6], [6, 19], [19, 20], [20, 94], [94, 95], [95, 88], [88, 178], [178, 175], [175, 174], [174, 196], [196, 3], [3, 51], [51, 48], [48, 115], [115, 131], [131, 134], [134, 102], [102, 49], [49, 220], [220, 305], [305, 289], [289, 290], [290, 305],
  
  // Lips (mouth) outline - outer lip
  [61, 146], [146, 91], [91, 181], [181, 84], [84, 17], [17, 314], [314, 405], [405, 320], [320, 307], [307, 375], [375, 321], [321, 308], [308, 324], [324, 318], [318, 13], [13, 82], [82, 81], [81, 80], [80, 78], [78, 95], [95, 88], [88, 178], [178, 87], [87, 14], [14, 317], [317, 402], [402, 318], [318, 324], [324, 308], [308, 321], [321, 375], [375, 307], [307, 320], [320, 405], [405, 314], [314, 17], [17, 84], [84, 181], [181, 91], [91, 146], [146, 61],
];

// Holistic connections (543 landmarks: 33 pose + 468 face + 21 left hand + 21 right hand)
// Structure: pose[0-32], face[33-500], leftHand[501-521], rightHand[522-542]
const HOLISTIC_CONNECTIONS = [
  // Pose connections (indices 0-32) - same as BlazePose (with finger connections)
  [10, 9], [9, 0], [0, 1], [1, 2], [2, 3], [3, 7],
  [0, 4], [4, 5], [5, 6], [6, 8],
  [12, 11], // Connect shoulders
  [11, 13], [13, 15], // Left arm: shoulder -> elbow -> wrist (no finger connections)
  [12, 14], [14, 16], // Right arm: shoulder -> elbow -> wrist (no finger connections)
  [12, 24], [11, 23], // Shoulders to hips
  [24, 26], [26, 28], [28, 30], [28, 32], // Right leg
  [23, 25], [25, 27], [27, 29], [27, 31], // Left leg
  [24, 23], // Torso
  // Left hand connections (indices 501-521, offset by 501 from hand base indices 0-20)
  ...HAND_CONNECTIONS.map(([a, b]) => [a + 501, b + 501]),
  // Right hand connections (indices 522-542, offset by 522 from hand base indices 0-20)
  ...HAND_CONNECTIONS.map(([a, b]) => [a + 522, b + 522]),
  // Note: Face connections (468 landmarks) are skipped for performance
  // Face mesh would add many connections and could impact performance
];

// Default to BlazePose for backward compatibility
export const POSE_CONNECTIONS = BLAZEPOSE_CONNECTIONS;

/**
 * Get pose connections based on number of landmarks (model type)
 * @param {number} landmarkCount - Number of landmarks
 * @returns {Array} Array of connection pairs
 */
export const getPoseConnections = (landmarkCount) => {
  if (landmarkCount === 17) {
    return MOVENET_CONNECTIONS;
  } else if (landmarkCount === 33) {
    return BLAZEPOSE_CONNECTIONS;
  } else if (landmarkCount === 6) {
    // BlazeFace: 6 face landmarks (face detection)
    return BLAZEFACE_CONNECTIONS;
  } else if (landmarkCount >= 3 && landmarkCount <= 10) {
    // Handle variable number of face landmarks (3-10) - create simple connections
    // This covers BlazeFace variations and other face detection models
    const connections = [];
    // Connect all points in a simple mesh (star pattern from center or sequential)
    for (let i = 0; i < landmarkCount - 1; i++) {
      connections.push([i, i + 1]);
      // Also connect to center point if we have one
      if (landmarkCount >= 4 && i < landmarkCount - 2) {
        const centerIndex = Math.floor(landmarkCount / 2);
        if (i !== centerIndex && i + 1 !== centerIndex) {
          connections.push([i, centerIndex]);
        }
      }
    }
    // Connect last to first if we have enough points
    if (landmarkCount >= 3) {
      connections.push([landmarkCount - 1, 0]);
    }
    return connections;
  } else if (landmarkCount === 468) {
    // MediaPipe Face Mesh: 468 face landmarks (face-only detection)
    return FACE_MESH_CONNECTIONS;
  } else if (landmarkCount === 543) {
    // MediaPipe Holistic: 33 pose + 468 face + 21 left hand + 21 right hand
    return HOLISTIC_CONNECTIONS;
  }
  // Default to BlazePose
  return BLAZEPOSE_CONNECTIONS;
};

// Use sketch config from product-level configuration
export const DRAWING_STYLES = {
  connectionColor: SKETCH_CONFIG.connectionColor,
  connectionWidth: SKETCH_CONFIG.connectionWidth,
  landmarkColor: SKETCH_CONFIG.landmarkColor,
  landmarkRadius: SKETCH_CONFIG.landmarkRadius,
  landmarkStrokeColor: SKETCH_CONFIG.landmarkStrokeColor || '#000000',
  landmarkStrokeWidth: SKETCH_CONFIG.landmarkStrokeWidth || 1,
};

// BlazePose/Holistic pose finger landmark indices
// Left: 17 (pinky), 19 (index), 21 (thumb)
// Right: 18 (pinky), 20 (index), 22 (thumb)
const POSE_FINGER_INDICES = [17, 18, 19, 20, 21, 22];

/**
 * Check if a landmark index should be skipped
 * Currently, we show all landmarks including fingers
 * @param {number} index - Landmark index
 * @param {number} landmarkCount - Total number of landmarks
 * @returns {boolean} True if landmark should be skipped
 */
const shouldSkipLandmark = (index, landmarkCount) => {
  // Show all landmarks including fingers
  // If you want to hide fingers, uncomment the line below:
  // if (landmarkCount === 33 || (landmarkCount === 543 && index < 33)) {
  //   return POSE_FINGER_INDICES.includes(index);
  // }
  return false;
};

/**
 * Get visibility threshold based on model type
 * MoveNet uses lower confidence scores, so we use a lower threshold
 * @param {number} landmarkCount - Number of landmarks (17 for MoveNet, 33 for BlazePose, 6 for BlazeFace, 468 for Face Mesh, 543 for Holistic)
 * @returns {number} Visibility threshold
 */
const getVisibilityThreshold = (landmarkCount) => {
  // MoveNet (17 keypoints) typically has lower confidence scores
  // BlazePose (33 keypoints) has higher visibility scores
  // BlazeFace (6 keypoints) - face detection landmarks may have variable visibility
  // Face Mesh (468 keypoints) - face landmarks typically have good visibility
  // Holistic (543 keypoints) - hands may have lower visibility, use moderate threshold
  if (landmarkCount === 17) {
    return 0.25;
  } else if (landmarkCount === 6 || (landmarkCount >= 3 && landmarkCount <= 10)) {
    return 0.1; // BlazeFace and similar face detection models - lower threshold for better detection
  } else if (landmarkCount === 468) {
    return 0.4; // Face mesh landmarks typically have good visibility
  } else if (landmarkCount === 543) {
    return 0.3; // Lower threshold for Holistic to show hands even with lower confidence
  }
  return 0.5; // BlazePose default
};

/**
 * Draws pose landmarks and connections on canvas
 * Note: Does not clear the canvas - assumes video frame is already drawn
 * @param {Array} landmarks - Array of pose landmarks
 * @param {HTMLCanvasElement} canvas - Canvas element to draw on
 * @param {CanvasRenderingContext2D} ctx - Canvas 2D context
 */
export const drawPose = (landmarks, canvas, ctx) => {
  if (!landmarks || landmarks.length === 0) {
    return;
  }

  // Save context state to avoid affecting other drawing operations
  ctx.save();

  const canvasWidth = canvas.width;
  const canvasHeight = canvas.height;
  const landmarksLength = landmarks.length;
  const visibilityThreshold = getVisibilityThreshold(landmarksLength);

  // Special handling for BlazeFace (6 landmarks): draw only bounding box
  if (landmarksLength === 6) {
    // Calculate bounding box from landmarks
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let hasValidLandmarks = false;

    for (let i = 0; i < landmarksLength; i++) {
      const landmark = landmarks[i];
      if (!landmark) continue;
      
      const isVisible = landmark.visibility === undefined || 
                        landmark.visibility >= visibilityThreshold;
      
      if (isVisible) {
        const x = landmark.x * canvasWidth;
        const y = landmark.y * canvasHeight;
        
        if (!isNaN(x) && !isNaN(y)) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
          hasValidLandmarks = true;
        }
      }
    }

    // Draw bounding box if we have valid landmarks
    if (hasValidLandmarks) {
      const width = maxX - minX;
      const height = maxY - minY;
      
      // Expand bounding box to cover full face
      // The 6 landmarks (eyes, nose, mouth) are in the center, so we need to expand
      // Typical face proportions: expand by ~1.5x width and ~1.8x height to cover forehead and chin
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      
      // Expand width by 1.5x and height by 1.8x to cover full face
      const expandedWidth = width * 1.5;
      const expandedHeight = height * 2;
      
      const expandedMinX = centerX - expandedWidth / 2;
      const expandedMinY = centerY - expandedHeight / 2;
      
      ctx.strokeStyle = DRAWING_STYLES.connectionColor;
      ctx.lineWidth = DRAWING_STYLES.connectionWidth;
      ctx.strokeRect(expandedMinX, expandedMinY, expandedWidth, expandedHeight);
    }

    // Restore context state and return early (no connections or markers)
    ctx.restore();
    return;
  }

  // For other models, draw connections and landmarks as before
  const connections = getPoseConnections(landmarksLength);

  // Draw connections - optimized batch drawing
  ctx.strokeStyle = DRAWING_STYLES.connectionColor;
  ctx.lineWidth = DRAWING_STYLES.connectionWidth;
  
  const connectionsLength = connections.length;

  // Batch draw connections for better performance
  ctx.beginPath();
  let hasPaths = false;
  
  for (let i = 0; i < connectionsLength; i++) {
    const [start, end] = connections[i];
    
    // Bounds check
    if (start >= landmarks.length || end >= landmarks.length) continue;
    
    const startLandmark = landmarks[start];
    const endLandmark = landmarks[end];
    
    // Skip if landmarks are null (e.g., undetected hands/face in Holistic)
    if (!startLandmark || !endLandmark) continue;
    
    // Check if landmarks are visible
    // Use model-specific threshold, or default to drawing if visibility is undefined
    // For Holistic, null landmarks are already filtered, so we check visibility
    const startVisible = startLandmark.visibility === undefined || 
                         startLandmark.visibility >= visibilityThreshold;
    const endVisible = endLandmark.visibility === undefined || 
                      endLandmark.visibility >= visibilityThreshold;
    
    if (startVisible && endVisible) {
      // Validate coordinates are valid numbers
      const startX = startLandmark.x * canvasWidth;
      const startY = startLandmark.y * canvasHeight;
      const endX = endLandmark.x * canvasWidth;
      const endY = endLandmark.y * canvasHeight;
      
      if (!isNaN(startX) && !isNaN(startY) && !isNaN(endX) && !isNaN(endY)) {
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        hasPaths = true;
      }
    }
  }
  
  if (hasPaths) {
    ctx.stroke();
  }

  // Draw landmarks with stroke outline for better visibility - optimized batch drawing
  const radius = DRAWING_STYLES.landmarkRadius;
  const twoPI = 2 * Math.PI;
  
  // Batch draw strokes first, then fills
  ctx.strokeStyle = DRAWING_STYLES.landmarkStrokeColor;
  ctx.lineWidth = DRAWING_STYLES.landmarkStrokeWidth;
  ctx.beginPath();
  
  for (let i = 0; i < landmarksLength; i++) {
    // Skip pose finger landmarks for BlazePose and Holistic
    if (shouldSkipLandmark(i, landmarksLength)) continue;
    
    const landmark = landmarks[i];
    if (!landmark) continue;
    
    // Check visibility with model-specific threshold
    const isVisible = landmark.visibility === undefined || 
                      landmark.visibility >= visibilityThreshold;
    
    if (isVisible) {
      const x = landmark.x * canvasWidth;
      const y = landmark.y * canvasHeight;
      
      // Validate coordinates are valid numbers
      if (!isNaN(x) && !isNaN(y)) {
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, twoPI);
      }
    }
  }
  ctx.stroke();
  
  // Batch draw fills
  ctx.fillStyle = DRAWING_STYLES.landmarkColor;
  ctx.beginPath();
  for (let i = 0; i < landmarksLength; i++) {
    // Skip pose finger landmarks for BlazePose and Holistic
    if (shouldSkipLandmark(i, landmarksLength)) continue;
    
    const landmark = landmarks[i];
    if (!landmark) continue;
    
    const isVisible = landmark.visibility === undefined || 
                      landmark.visibility >= visibilityThreshold;
    
    if (isVisible) {
      const x = landmark.x * canvasWidth;
      const y = landmark.y * canvasHeight;
      
      if (!isNaN(x) && !isNaN(y)) {
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, twoPI);
      }
    }
  }
  ctx.fill();

  // Restore context state
  ctx.restore();
};

