# How to Add a New Pose Detection Model

This guide explains how to add a new pose detection model to the extensible registry system. You can add as many models as you want!

## Quick Start

To add a new model, you need to:
1. Create a model class that extends `BasePoseModel`
2. Register the model using `registerModel()`
3. (Optional) Create a custom handler if needed

## Step-by-Step Guide

### Step 1: Create Your Model Class

Create a new file or add to an existing file. Your model class must extend `BasePoseModel` and implement two methods:

```javascript
import { BasePoseModel } from '../models/poseModelFactory';

class MyNewModel extends BasePoseModel {
  async load() {
    // Initialize and load your model here
    // Set this.isLoaded = true when done
    this.isLoaded = true;
  }

  async detect(video, timestamp) {
    // Run pose detection on the video frame
    // Return landmarks in this format:
    // [{x, y, z, visibility}, {x, y, z, visibility}, ...]
    // 
    // Coordinates should be normalized (0-1 range)
    // x, y: normalized coordinates (0-1)
    // z: depth (optional, can be 0 for 2D models)
    // visibility: confidence score (0-1)
    
    if (!this.model || !video) return null;
    
    // Your detection logic here
    const landmarks = []; // Your detected landmarks
    
    return landmarks;
  }

  dispose() {
    // Clean up resources when model is unloaded
    if (this.model) {
      // Dispose of your model
      this.model = null;
    }
  }
}
```

### Step 2: Define Model Configuration

Create a configuration object with all settings your model needs:

```javascript
const MY_MODEL_CONFIG = {
  modelType: 'mymodel',  // Unique identifier
  modelUrl: '/models/mymodel/model.json',  // Path to your model files
  minConfidence: 0.5,  // Any other config your model needs
  // ... add other configuration options
};
```

### Step 3: Define Model Metadata

Create metadata that describes your model (used in UI):

```javascript
const MY_MODEL_METADATA = {
  name: 'My Model Name',           // Display name
  provider: 'My Provider',          // e.g., 'TensorFlow.js', 'MediaPipe'
  keypoints: 17,                    // Number of keypoints detected
  has3D: false,                     // Does it support 3D coordinates?
  hasWorldLandmarks: false,         // Does it provide world coordinates?
  description: 'Description of what this model does',
};
```

### Step 4: Create Factory Function (Optional)

If your model needs special initialization, create a factory function:

```javascript
const createMyModel = (config, useWorker) => {
  // useWorker parameter is available if you want worker support
  return new MyNewModel(config);
};
```

If your model follows the standard pattern, you can skip this step and use the default factory.

### Step 5: Register Your Model

Import `registerModel` and register your model. You can do this in:

**Option A: In `src/config/poseConfig.js`** (after the default models)

```javascript
import { registerModel } from './poseConfig';
import { BasePoseModel } from '../models/poseModelFactory';

// ... your model class and config ...

// Register the model
registerModel(
  'mymodel',              // Model type identifier
  MY_MODEL_CONFIG,        // Configuration
  MY_MODEL_METADATA,      // Metadata
  createMyModel           // Factory function (optional)
);
```

**Option B: In a separate file** (e.g., `src/models/myModels.js`)

```javascript
// src/models/myModels.js
import { registerModel } from '../config/poseConfig';
import { BasePoseModel } from './poseModelFactory';

// ... your model class and config ...

registerModel('mymodel', MY_MODEL_CONFIG, MY_MODEL_METADATA, createMyModel);

// Then import this file in src/index.js or src/App.js:
// import './models/myModels';
```

**Option C: Directly in `src/App.js`** (before the component renders)

```javascript
import { registerModel } from './config/poseConfig';
// ... register your model here
```

### Step 6: (Optional) Create Custom Handler

If your model needs special inference handling (different from BlazePose/MoveNet), create a handler:

```javascript
const createMyModelHandler = (
  poseModelRef,
  lastLandmarksRef,
  lastAnglesRef,
  lastOrientationsRef,
  angleSmootherRef,
  orientationSmootherRef,
  landmarkSmootherRef,
  setAngles,
  setOrientations,
  modelMetadataRef,
  frameSkipCounterRef,
  shouldRunDetection,
  isRunningRef
) => {
  return async (video, canvas, ctx, currentFps) => {
    // Custom inference logic
    // Access model via: poseModelRef.current
    // Update landmarks via: lastLandmarksRef.current = landmarks
    // Return landmarks or null
  };
};

// Register with handler
registerModel(
  'mymodel',
  MY_MODEL_CONFIG,
  MY_MODEL_METADATA,
  createMyModel,
  createMyModelHandler  // Custom handler
);
```

Most models can use the default handlers, so this step is usually optional.

## Complete Example

Here's a complete example adding a hypothetical "PoseNet" model:

```javascript
// src/models/posenetModel.js
import { registerModel } from '../config/poseConfig';
import { BasePoseModel } from './poseModelFactory';
// import * as posenet from '@tensorflow-models/posenet'; // if using PoseNet

class PoseNetModel extends BasePoseModel {
  async load() {
    try {
      // Load your model
      // this.model = await posenet.load({...});
      this.isLoaded = true;
      console.log('PoseNet model loaded');
    } catch (error) {
      console.error('Error loading PoseNet:', error);
      throw error;
    }
  }

  async detect(video, timestamp) {
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    try {
      // Run detection
      // const pose = await this.model.estimateSinglePose(video, {...});
      
      // Convert to standard format
      // const landmarks = pose.keypoints.map(kp => ({
      //   x: kp.position.x / video.videoWidth,  // Normalize
      //   y: kp.position.y / video.videoHeight,
      //   z: 0,
      //   visibility: kp.score,
      // }));
      
      // return landmarks;
      return null; // Placeholder
    } catch (error) {
      console.error('Error running PoseNet detection:', error);
      return null;
    }
  }

  dispose() {
    if (this.model) {
      this.model = null;
    }
  }
}

// Configuration
const POSENET_CONFIG = {
  modelType: 'posenet',
  modelUrl: '/models/posenet/model.json',
  minPoseScore: 0.25,
  architecture: 'MobileNetV1',
  outputStride: 16,
};

// Metadata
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
```

Then import it in your app:

```javascript
// src/index.js or src/App.js
import './models/posenetModel';
```

## What Happens Automatically

Once registered, your model will:
- ✅ Appear in the ModelSelector dropdown
- ✅ Work with the pose detection hook
- ✅ Support angle calculations
- ✅ Support pose drawing
- ✅ Work with jump detection
- ✅ Show proper metadata in the UI

## Model Requirements

Your model's `detect()` method must return landmarks in this format:

```javascript
[
  { x: 0.5, y: 0.3, z: 0, visibility: 0.9 },  // Keypoint 1
  { x: 0.6, y: 0.4, z: 0, visibility: 0.8 },  // Keypoint 2
  // ... more keypoints
]
```

Where:
- `x`, `y`: Normalized coordinates (0-1 range)
- `z`: Depth coordinate (0 for 2D models)
- `visibility`: Confidence score (0-1)

## Testing Your Model

1. **Check Registration**: Your model should appear in the ModelSelector dropdown
2. **Test Loading**: Select your model and verify it loads without errors
3. **Test Detection**: Start the camera and verify landmarks are detected
4. **Check Console**: Look for any errors or warnings

## Troubleshooting

### Model doesn't appear in dropdown
- Make sure you called `registerModel()` before the app renders
- Check that you imported the registration file
- Verify the model type identifier is unique

### Model fails to load
- Check browser console for errors
- Verify model file paths are correct
- Ensure model files are in the `public/models/` directory

### Detection returns null
- Verify `video.readyState === video.HAVE_ENOUGH_DATA`
- Check that your model is loaded (`this.isLoaded === true`)
- Ensure your detection logic returns the correct format

### Landmarks not displaying
- Verify landmarks are in normalized format (0-1)
- Check that visibility scores are between 0-1
- Ensure you're returning an array of landmark objects

## File Structure

```
src/
├── config/
│   ├── poseConfig.js              # Model registry (add registration here or import)
│   └── MODEL_REGISTRATION_EXAMPLE.js  # More examples
├── models/
│   ├── poseModelFactory.js        # BasePoseModel class
│   └── myNewModel.js              # Your new model (create this)
└── components/
    └── ModelSelector.js           # Automatically shows all registered models
```

## Advanced: Custom Handlers

If your model needs special inference handling, you can create a custom handler. See `src/hooks/modelHandlers.js` for examples of `createBlazePoseHandler` and `createMoveNetHandler`.

The handler receives all the necessary refs and callbacks to:
- Run inference
- Update landmarks
- Calculate angles
- Update state

## Need Help?

- Check `src/config/MODEL_REGISTRATION_EXAMPLE.js` for more examples
- Look at existing models: `BlazePoseModel` and `MoveNetModel` in `poseModelFactory.js`
- Check the console for registration messages: `✓ Registered model: ...`

## Summary Checklist

- [ ] Created model class extending `BasePoseModel`
- [ ] Implemented `load()` method
- [ ] Implemented `detect()` method returning landmarks in correct format
- [ ] Defined configuration object
- [ ] Defined metadata object
- [ ] Called `registerModel()` with all parameters
- [ ] Imported registration file in app entry point
- [ ] Tested model appears in dropdown
- [ ] Tested model loads successfully
- [ ] Tested detection works correctly

That's it! Your model is now part of the extensible system. 🎉

