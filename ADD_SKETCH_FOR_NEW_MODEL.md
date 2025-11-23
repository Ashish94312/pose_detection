# How to Add a Sketch (Renderer) for a New Model

This guide explains how to add a pose sketch renderer when you add a new pose detection model. The renderer draws the skeleton and keypoints on the canvas.

## Overview

When you add a new model, you need to:
1. **Register the model** (see `ADD_NEW_MODEL.md`)
2. **Create a renderer** (this guide)
3. **Register the renderer** (this guide)

The renderer automatically draws the skeleton and keypoints when your model is selected.

## Quick Start

To add a renderer for your new model:

1. Create a renderer class extending `BasePoseRenderer`
2. Define skeleton connections (which joints connect to form the skeleton)
3. Register the renderer with `registerRenderer()`

## Step-by-Step Guide

### Step 1: Understand Joint Names

Your model's landmarks must be mapped to standard joint names. The system uses these joint names:

#### Standard Joint Names (BlazePose 33-point format)

**Face (11 joints):**
- `nose`, `leftEyeInner`, `leftEye`, `leftEyeOuter`
- `rightEyeInner`, `rightEye`, `rightEyeOuter`
- `leftEar`, `rightEar`
- `mouthLeft`, `mouthRight`

**Upper Body (12 joints):**
- `leftShoulder`, `rightShoulder`
- `leftElbow`, `rightElbow`
- `leftWrist`, `rightWrist`
- `leftPinky`, `rightPinky`
- `leftIndex`, `rightIndex`
- `leftThumb`, `rightThumb`

**Lower Body (10 joints):**
- `leftHip`, `rightHip`
- `leftKnee`, `rightKnee`
- `leftAnkle`, `rightAnkle`
- `leftHeel`, `rightHeel`
- `leftFootIndex`, `rightFootIndex`

#### MoveNet 17-point format

If your model uses 17 keypoints (like MoveNet), use these names:
- `nose`, `leftEye`, `rightEye`, `leftEar`, `rightEar`
- `leftShoulder`, `rightShoulder`
- `leftElbow`, `rightElbow`
- `leftWrist`, `rightWrist`
- `leftHip`, `rightHip`
- `leftKnee`, `rightKnee`
- `leftAnkle`, `rightAnkle`

**Important:** Your model's `detect()` method should return landmarks that get mapped to these joint names by the pose schema. See `src/utils/poseSchema.js` for how landmarks are mapped.

### Step 2: Create Your Renderer Class

Create a new renderer class that extends `BasePoseRenderer`:

```javascript
import { BasePoseRenderer } from '../utils/poseRenderer';

class MyModelRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    
    // Define skeleton connections
    // Each connection is [startJoint, endJoint]
    // Use the standard joint names from Step 1
    this.connections = [
      // Face connections (if your model has face keypoints)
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
```

### Step 3: Define Skeleton Connections

The `connections` array defines which joints connect to form the skeleton. Each connection is a pair `[startJoint, endJoint]`.

**Example for 17-point model (MoveNet-style):**

```javascript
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
```

**Example for 33-point model (BlazePose-style):**

```javascript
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
```

### Step 4: Register Your Renderer

Register your renderer using `registerRenderer()`. You can do this in the same file where you register your model, or in a separate file.

**Option A: In your model registration file**

```javascript
// src/models/myModel.js
import { registerModel } from '../config/poseConfig';
import { BasePoseModel } from './poseModelFactory';
import { registerRenderer } from '../utils/poseRenderer';
import { BasePoseRenderer } from '../utils/poseRenderer';

// ... your model class ...

// ... your model registration ...

// Register the renderer
class MyModelRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    this.connections = [
      // ... your connections ...
    ];
  }
}

registerRenderer('mymodel', (config) => new MyModelRenderer(config), {
  skeletonColor: '#00ff00',  // Green skeleton lines
  keypointColor: '#ff0000',  // Red keypoint circles
  keypointRadius: 4,         // Keypoint circle size
  lineWidth: 2,              // Skeleton line width
  minVisibility: 0.5,        // Minimum visibility to render
});
```

**Option B: In `src/config/poseConfig.js`**

```javascript
// src/config/poseConfig.js
import { registerRenderer } from '../utils/poseRenderer';
import { BasePoseRenderer } from '../utils/poseRenderer';

// ... existing code ...

// Register renderer for your new model
class MyModelRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    this.connections = [
      // ... your connections ...
    ];
  }
}

registerRenderer('mymodel', (config) => new MyModelRenderer(config), {
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
});
```

**Option C: In a separate renderer file**

```javascript
// src/utils/renderers/myModelRenderer.js
import { BasePoseRenderer, registerRenderer } from '../poseRenderer';

class MyModelRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    this.connections = [
      // ... your connections ...
    ];
  }
}

registerRenderer('mymodel', (config) => new MyModelRenderer(config), {
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
});

// Then import this file in src/index.js or src/App.js:
// import './utils/renderers/myModelRenderer';
```

### Step 5: That's It!

Once registered, your renderer will automatically be used when your model is selected. The system will:
- ✅ Automatically get the renderer for your model type
- ✅ Draw skeleton connections
- ✅ Draw keypoint circles
- ✅ Handle visibility filtering
- ✅ Work with the pose detection pipeline

## Complete Example

Here's a complete example for a hypothetical "PoseNet" model with 17 keypoints:

```javascript
// src/models/posenetModel.js
import { registerModel } from '../config/poseConfig';
import { BasePoseModel } from './poseModelFactory';
import { registerRenderer } from '../utils/poseRenderer';
import { BasePoseRenderer } from '../utils/poseRenderer';

// Model class (from ADD_NEW_MODEL.md)
class PoseNetModel extends BasePoseModel {
  // ... model implementation ...
}

// Renderer class
class PoseNetRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    
    // PoseNet has 17 keypoints (same as MoveNet)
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

// Model configuration
const POSENET_CONFIG = {
  modelType: 'posenet',
  modelUrl: '/models/posenet/model.json',
  minPoseScore: 0.25,
};

// Model metadata
const POSENET_METADATA = {
  name: 'PoseNet',
  provider: 'TensorFlow.js',
  keypoints: 17,
  has3D: false,
  hasWorldLandmarks: false,
  description: 'Real-time pose estimation with 17 keypoints',
};

// Factory function
const createPoseNetModel = (config) => new PoseNetModel(config);

// Register the model
registerModel(
  'posenet',
  POSENET_CONFIG,
  POSENET_METADATA,
  createPoseNetModel
);

// Register the renderer
registerRenderer('posenet', (config) => new PoseNetRenderer(config), {
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
  keypointRadius: 4,
  lineWidth: 2,
  minVisibility: 0.5,
});
```

## Advanced: Custom Rendering Logic

If you need custom rendering behavior, you can override methods:

```javascript
class CustomRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    this.connections = [
      // ... connections ...
    ];
  }
  
  // Override skeleton drawing
  drawSkeleton(ctx, joints, canvasWidth, canvasHeight) {
    // Custom skeleton drawing logic
    // Or call super.drawSkeleton() to use default
    super.drawSkeleton(ctx, joints, canvasWidth, canvasHeight);
    
    // Add custom drawing here
  }
  
  // Override keypoint drawing
  drawKeypoints(ctx, joints, canvasWidth, canvasHeight) {
    // Custom keypoint drawing logic
    super.drawKeypoints(ctx, joints, canvasWidth, canvasHeight);
  }
  
  // Override visibility check
  isJointVisible(joint) {
    // Custom visibility logic
    // For example, higher threshold
    return joint && joint.visibility >= 0.7;
  }
}
```

## Configuration Options

When registering a renderer, you can set default configuration:

```javascript
registerRenderer('mymodel', (config) => new MyModelRenderer(config), {
  // Rendering toggles
  showSkeleton: true,        // Draw skeleton connections
  showKeypoints: true,       // Draw keypoint circles
  showLabels: false,         // Show joint labels (debugging)
  
  // Colors
  skeletonColor: '#00ff00',  // Skeleton line color (green)
  keypointColor: '#ff0000',  // Keypoint circle color (red)
  
  // Sizes
  keypointRadius: 4,         // Keypoint circle radius (pixels)
  lineWidth: 2,              // Skeleton line width (pixels)
  
  // Visibility
  minVisibility: 0.5,        // Minimum visibility to render (0-1)
});
```

## Troubleshooting

### Renderer not drawing

1. **Check renderer is registered**: Verify `registerRenderer()` was called
2. **Check model type matches**: Renderer model type must match model registration type
3. **Check joint names**: Ensure joint names in `connections` match the pose schema
4. **Check visibility**: Joints with visibility < `minVisibility` won't render
5. **Check console**: Look for errors in browser console

### Wrong skeleton connections

1. **Verify joint names**: Check that joint names in `connections` are correct
2. **Check pose schema**: Ensure your model's landmarks map to the correct joint names
3. **Test with labels**: Enable `showLabels: true` to see joint names

### Skeleton not matching model

1. **Check landmark count**: Ensure your model returns the expected number of landmarks
2. **Check landmark mapping**: Verify landmarks are mapped correctly in `poseSchema.js`
3. **Check connections**: Ensure `connections` array matches your model's skeleton structure

### Performance issues

1. **Reduce keypoint radius**: Smaller `keypointRadius` = better performance
2. **Increase visibility threshold**: Higher `minVisibility` = fewer joints to render
3. **Disable keypoints**: Set `showKeypoints: false` to only draw skeleton

## Reference: Built-in Renderers

### BlazePoseRenderer
- **Model type**: `blazepose`
- **Keypoints**: 33
- **File**: `src/utils/poseRenderer.js` (lines 242-303)

### MoveNetRenderer
- **Model type**: `movenet`
- **Keypoints**: 17
- **File**: `src/utils/poseRenderer.js` (lines 309-344)

### HolisticRenderer
- **Model type**: `holistic`
- **Keypoints**: 33 (pose) + 468 (face) + 21 (left hand) + 21 (right hand)
- **File**: `src/utils/poseRenderer.js` (lines 350-499)

## Summary Checklist

When adding a renderer for a new model:

- [ ] Created renderer class extending `BasePoseRenderer`
- [ ] Defined `connections` array with skeleton connections
- [ ] Used correct joint names (matching pose schema)
- [ ] Called `registerRenderer()` with model type
- [ ] Set default configuration (colors, sizes, etc.)
- [ ] Tested renderer appears when model is selected
- [ ] Tested skeleton draws correctly
- [ ] Tested keypoints draw correctly
- [ ] Verified joint names match pose data

## Related Documentation

- **Adding Models**: See `ADD_NEW_MODEL.md` for how to add a new model
- **Pose Schema**: See `src/utils/poseSchema.js` for joint name mapping
- **Renderer System**: See `src/utils/poseRenderer.README.md` for detailed renderer documentation
- **Pose Data Schema**: See `POSE_DATA_SCHEMA.md` for pose data structure

## Need Help?

- Check existing renderers in `src/utils/poseRenderer.js` for examples
- Verify joint names match the pose schema in `src/utils/poseSchema.js`
- Check browser console for registration messages: `✓ Registered renderer: ...`
- Enable `showLabels: true` to debug joint names

That's it! Your renderer will automatically work with your model. 🎨

