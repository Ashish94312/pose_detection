# Adding Sketch/Drawing Support to Any Model

This guide explains how to add pose skeleton drawing (sketch) functionality to any pose detection model in the system.

## Table of Contents

1. [Overview](#overview)
2. [Quick Start](#quick-start)
3. [Method 1: Automatic Detection (Recommended)](#method-1-automatic-detection-recommended)
4. [Method 2: Custom Drawing Handler](#method-2-custom-drawing-handler)
5. [Understanding Connections](#understanding-connections)
6. [Customization Options](#customization-options)
7. [Examples](#examples)
8. [Troubleshooting](#troubleshooting)

---

## Overview

The sketch system automatically detects model type by landmark count and uses appropriate connections. For most models, you only need to:

1. **Define connections** - Which landmarks should be connected with lines
2. **Set visibility threshold** - Minimum confidence to show a landmark
3. **Optionally skip landmarks** - Hide certain landmarks (e.g., fingers, face)

The system supports:
- **Automatic detection** - Works automatically based on landmark count
- **Custom handlers** - Full control over drawing logic
- **Model-specific settings** - Different thresholds and styles per model

---

## Quick Start

### Step 1: Add Connections Array

In `src/utils/poseDrawing.js`, add your model's connections:

```javascript
// Example: PoseNet (17 keypoints, similar to MoveNet)
const POSENET_CONNECTIONS = [
  // Face
  [0, 1], [1, 2], [2, 3], [3, 4], // Nose to eyes to ears
  // Upper body
  [5, 6], // Shoulders
  [5, 7], [7, 9], // Left arm
  [6, 8], [8, 10], // Right arm
  // Torso
  [5, 11], [6, 12], // Shoulders to hips
  [11, 12], // Hips
  // Lower body
  [11, 13], [13, 15], // Left leg
  [12, 14], [14, 16], // Right leg
];
```

### Step 2: Update `getPoseConnections()`

Add your model to the connection selector:

```javascript
export const getPoseConnections = (landmarkCount) => {
  if (landmarkCount === 17) {
    return MOVENET_CONNECTIONS; // or POSENET_CONNECTIONS
  } else if (landmarkCount === 33) {
    return BLAZEPOSE_CONNECTIONS;
  } else if (landmarkCount === 543) {
    return HOLISTIC_CONNECTIONS;
  } else if (landmarkCount === YOUR_MODEL_COUNT) {
    return YOUR_MODEL_CONNECTIONS;
  }
  // Default fallback
  return BLAZEPOSE_CONNECTIONS;
};
```

### Step 3: Set Visibility Threshold (Optional)

Update `getVisibilityThreshold()` if your model uses different confidence scores:

```javascript
const getVisibilityThreshold = (landmarkCount) => {
  if (landmarkCount === 17) {
    return 0.25; // MoveNet - lower confidence
  } else if (landmarkCount === YOUR_MODEL_COUNT) {
    return 0.4; // Your model's threshold
  }
  return 0.5; // BlazePose default
};
```

**That's it!** Your model will now draw automatically.

---

## Method 1: Automatic Detection (Recommended)

The system automatically detects model type by landmark count. This is the easiest method.

### How It Works

1. `drawPose()` is called with landmarks array
2. System counts landmarks: `landmarks.length`
3. `getPoseConnections(landmarkCount)` returns appropriate connections
4. `getVisibilityThreshold(landmarkCount)` returns appropriate threshold
5. Drawing happens automatically

### Requirements

Your model must return landmarks in this format:

```javascript
[
  { x: 0.5, y: 0.5, z: 0, visibility: 0.9 }, // Landmark 0
  { x: 0.6, y: 0.4, z: 0.1, visibility: 0.8 }, // Landmark 1
  // ... more landmarks
]
```

**Key points:**
- `x`, `y` must be **normalized coordinates** (0-1 range)
- `z` is optional (0 if not available)
- `visibility` is optional (1.0 if not available, but recommended)

### Example: Adding a 25-Keypoint Model

```javascript
// 1. Define connections
const MY_MODEL_CONNECTIONS = [
  // Face (indices 0-4)
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Upper body (indices 5-12)
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10],
  // Torso (indices 11-14)
  [11, 12], [11, 13], [12, 14],
  // Lower body (indices 15-24)
  [15, 16], [16, 18], [17, 19], [19, 21],
  // ... more connections
];

// 2. Update getPoseConnections()
export const getPoseConnections = (landmarkCount) => {
  if (landmarkCount === 17) {
    return MOVENET_CONNECTIONS;
  } else if (landmarkCount === 25) {
    return MY_MODEL_CONNECTIONS; // Your model
  } else if (landmarkCount === 33) {
    return BLAZEPOSE_CONNECTIONS;
  }
  return BLAZEPOSE_CONNECTIONS;
};

// 3. Update visibility threshold (optional)
const getVisibilityThreshold = (landmarkCount) => {
  if (landmarkCount === 25) {
    return 0.35; // Your model's threshold
  }
  // ... existing thresholds
};
```

---

## Method 2: Custom Drawing Handler

For full control, register a custom drawing handler when registering your model.

### Step 1: Create Custom Drawing Function

```javascript
// src/utils/myModelDrawing.js
export const drawMyModel = (landmarks, canvas, ctx) => {
  if (!landmarks || landmarks.length === 0) {
    return;
  }

  ctx.save();

  const canvasWidth = canvas.width;
  const canvasHeight = canvas.height;

  // Custom drawing logic here
  // Example: Draw only upper body
  const connections = [
    [0, 1], [1, 2], // Face
    [3, 4], [3, 5], [4, 6], // Arms
    // ... your connections
  ];

  // Draw connections
  ctx.strokeStyle = '#00E5FF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  
  for (const [start, end] of connections) {
    if (start >= landmarks.length || end >= landmarks.length) continue;
    
    const startLandmark = landmarks[start];
    const endLandmark = landmarks[end];
    
    if (!startLandmark || !endLandmark) continue;
    if (startLandmark.visibility < 0.5 || endLandmark.visibility < 0.5) continue;
    
    const startX = startLandmark.x * canvasWidth;
    const startY = startLandmark.y * canvasHeight;
    const endX = endLandmark.x * canvasWidth;
    const endY = endLandmark.y * canvasHeight;
    
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
  }
  
  ctx.stroke();

  // Draw landmarks
  ctx.fillStyle = '#FFD700';
  ctx.beginPath();
  
  for (let i = 0; i < landmarks.length; i++) {
    const landmark = landmarks[i];
    if (!landmark || landmark.visibility < 0.5) continue;
    
    const x = landmark.x * canvasWidth;
    const y = landmark.y * canvasHeight;
    
    ctx.moveTo(x + 4, y);
    ctx.arc(x, y, 4, 0, 2 * Math.PI);
  }
  
  ctx.fill();

  ctx.restore();
};
```

### Step 2: Register with Custom Drawing Handler

```javascript
// src/models/registerMyModel.js
import { registerModel } from '../config/poseConfig';
import { MyModel } from './MyModel';
import { createMyModelHandler } from '../hooks/modelHandlers';
import { drawMyModel } from '../utils/myModelDrawing'; // Import custom drawing

const MY_MODEL_CONFIG = {
  modelType: 'mymodel',
  modelPath: '/models/mymodel/model.json',
};

registerModel('mymodel', MY_MODEL_CONFIG, {
  name: 'My Model',
  provider: 'Custom',
  keypoints: 25,
  has3D: true,
  hasWorldLandmarks: false,
  description: 'My custom pose model',
}, MyModel, createMyModelHandler, drawMyModel); // Pass custom drawing handler
```

---

## Understanding Connections

### Connection Format

Connections are arrays of `[startIndex, endIndex]` pairs:

```javascript
[11, 13] // Connect landmark 11 (left shoulder) to landmark 13 (left elbow)
```

### Common Patterns

#### 1. Chain Connections (Arms, Legs)
```javascript
[11, 13], [13, 15], [15, 17] // Shoulder -> Elbow -> Wrist -> Finger
```

#### 2. Star Connections (Fingers from Wrist)
```javascript
[15, 17], [15, 19], [15, 21] // Wrist -> Pinky, Index, Thumb
```

#### 3. Bilateral Connections (Left/Right)
```javascript
[11, 13], [12, 14] // Left arm, Right arm
```

#### 4. Face Connections
```javascript
[0, 1], [1, 2], [2, 3] // Nose -> Eye -> Eye -> Ear
```

### Finding Landmark Indices

Check your model's documentation or landmark indices file:

```javascript
// src/utils/poseAngles.js
export const MY_MODEL_LANDMARK_INDICES = {
  NOSE: 0,
  LEFT_EYE: 1,
  RIGHT_EYE: 2,
  LEFT_SHOULDER: 5,
  RIGHT_SHOULDER: 6,
  // ... etc
};
```

Then use in connections:

```javascript
const MY_MODEL_CONNECTIONS = [
  [MY_MODEL_LANDMARK_INDICES.LEFT_SHOULDER, MY_MODEL_LANDMARK_INDICES.LEFT_ELBOW],
  // ... etc
];
```

---

## Customization Options

### 1. Skip Certain Landmarks

To hide specific landmarks (e.g., fingers, face):

```javascript
// In poseDrawing.js
const MY_MODEL_SKIP_INDICES = [17, 18, 19, 20]; // Finger indices

const shouldSkipLandmark = (index, landmarkCount) => {
  if (landmarkCount === YOUR_MODEL_COUNT) {
    return MY_MODEL_SKIP_INDICES.includes(index);
  }
  // ... other models
  return false;
};
```

### 2. Model-Specific Visibility Threshold

```javascript
const getVisibilityThreshold = (landmarkCount) => {
  if (landmarkCount === YOUR_MODEL_COUNT) {
    return 0.3; // Lower threshold for your model
  }
  // ... other models
  return 0.5;
};
```

### 3. Custom Drawing Styles

You can override styles per model in your custom drawing handler:

```javascript
export const drawMyModel = (landmarks, canvas, ctx) => {
  // Use custom colors
  ctx.strokeStyle = '#FF0000'; // Red connections
  ctx.fillStyle = '#00FF00';   // Green landmarks
  ctx.lineWidth = 3;           // Thicker lines
  
  // ... drawing logic
};
```

Or use the global styles from config:

```javascript
import { DRAWING_STYLES } from './poseDrawing';

export const drawMyModel = (landmarks, canvas, ctx) => {
  ctx.strokeStyle = DRAWING_STYLES.connectionColor;
  ctx.fillStyle = DRAWING_STYLES.landmarkColor;
  // ... drawing logic
};
```

### 4. Conditional Connections

Show/hide connections based on visibility:

```javascript
for (const [start, end] of connections) {
  const startLandmark = landmarks[start];
  const endLandmark = landmarks[end];
  
  // Only draw if both landmarks are visible
  if (startLandmark?.visibility >= 0.5 && endLandmark?.visibility >= 0.5) {
    // Draw connection
  }
}
```

---

## Examples

### Example 1: Simple 17-Keypoint Model (Like MoveNet)

```javascript
// In poseDrawing.js

// 1. Define connections
const SIMPLE_MODEL_CONNECTIONS = [
  // Face
  [0, 1], [0, 2], [1, 3], [2, 4],
  // Upper body
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10],
  // Torso
  [5, 11], [6, 12], [11, 12],
  // Lower body
  [11, 13], [13, 15], [12, 14], [14, 16],
];

// 2. Add to getPoseConnections()
export const getPoseConnections = (landmarkCount) => {
  if (landmarkCount === 17) {
    return SIMPLE_MODEL_CONNECTIONS;
  }
  // ... other models
};
```

### Example 2: Model with Hands (Like Holistic)

```javascript
// Model has: 33 pose + 21 left hand + 21 right hand = 75 landmarks

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],     // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],     // Index
  // ... more hand connections
];

const MY_MODEL_WITH_HANDS_CONNECTIONS = [
  // Pose connections (indices 0-32)
  [11, 13], [13, 15], // Left arm
  [12, 14], [14, 16], // Right arm
  // ... other pose connections
  
  // Left hand (indices 33-53, offset by 33)
  ...HAND_CONNECTIONS.map(([a, b]) => [a + 33, b + 33]),
  
  // Right hand (indices 54-74, offset by 54)
  ...HAND_CONNECTIONS.map(([a, b]) => [a + 54, b + 54]),
];

export const getPoseConnections = (landmarkCount) => {
  if (landmarkCount === 75) {
    return MY_MODEL_WITH_HANDS_CONNECTIONS;
  }
  // ... other models
};
```

### Example 3: Custom Drawing with Special Effects

```javascript
export const drawMyModelWithEffects = (landmarks, canvas, ctx) => {
  if (!landmarks || landmarks.length === 0) return;

  ctx.save();

  // Draw with gradient
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#FF0000');
  gradient.addColorStop(1, '#0000FF');
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 3;

  // Draw connections with glow effect
  ctx.shadowBlur = 10;
  ctx.shadowColor = '#00FFFF';

  // ... drawing logic

  ctx.restore();
};
```

---

## Troubleshooting

### Problem: No sketch appears

**Solutions:**
1. Check landmark format - must have `x`, `y` in normalized (0-1) coordinates
2. Check visibility - landmarks with `visibility < threshold` won't be drawn
3. Verify connections - ensure indices match your model's landmark structure
4. Check console for errors

### Problem: Wrong connections drawn

**Solutions:**
1. Verify landmark indices match your model
2. Check `getPoseConnections()` returns correct array for your landmark count
3. Ensure connections use correct indices (0-based)

### Problem: Some landmarks missing

**Solutions:**
1. Lower visibility threshold in `getVisibilityThreshold()`
2. Check if landmarks are being skipped in `shouldSkipLandmark()`
3. Verify model is returning all landmarks

### Problem: Sketch appears but wrong size/position

**Solutions:**
1. Ensure landmarks use **normalized coordinates** (0-1), not pixel coordinates
2. Check canvas dimensions match video dimensions
3. Verify coordinate system (some models use y=0 at top, others at bottom)

### Debug Tips

Add logging to see what's happening:

```javascript
export const getPoseConnections = (landmarkCount) => {
  console.log('[drawPose] Landmark count:', landmarkCount);
  
  if (landmarkCount === YOUR_COUNT) {
    console.log('[drawPose] Using YOUR_MODEL_CONNECTIONS');
    return YOUR_MODEL_CONNECTIONS;
  }
  // ...
};
```

Check landmark values:

```javascript
export const drawPose = (landmarks, canvas, ctx) => {
  console.log('[drawPose] Sample landmark:', landmarks[0]);
  console.log('[drawPose] Visibility threshold:', getVisibilityThreshold(landmarks.length));
  // ... rest of drawing
};
```

---

## Best Practices

1. **Use normalized coordinates** - Always convert to 0-1 range before returning landmarks
2. **Provide visibility scores** - Helps filter low-confidence landmarks
3. **Test with different poses** - Ensure connections work in various positions
4. **Document landmark indices** - Create a constants file for your model
5. **Handle edge cases** - Check for null/undefined landmarks
6. **Optimize connections** - Don't draw unnecessary connections (e.g., face mesh for performance)

---

## File Structure

```
src/
├── utils/
│   ├── poseDrawing.js          # Main drawing logic, connections, thresholds
│   └── poseAngles.js            # Landmark indices constants
├── config/
│   └── poseConfig.js            # Model registry (register custom drawing handler)
└── models/
    └── registerDefaultModels.js # Model registration examples
```

---

## Quick Reference

### Connection Format
```javascript
[startIndex, endIndex] // Connect two landmarks
```

### Landmark Format
```javascript
{ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }
```

### Register Custom Drawing
```javascript
registerModel('mymodel', config, metadata, ModelClass, handlerFactory, customDrawingFunction);
```

### Key Functions
- `getPoseConnections(landmarkCount)` - Get connections for model
- `getVisibilityThreshold(landmarkCount)` - Get visibility threshold
- `shouldSkipLandmark(index, landmarkCount)` - Skip specific landmarks
- `drawPose(landmarks, canvas, ctx)` - Default drawing function

---

## Need Help?

- Check existing models in `src/utils/poseDrawing.js` for examples
- See `ADD_NEW_MODEL.md` for general model integration
- Review `MODULAR_ARCHITECTURE.md` for system architecture

