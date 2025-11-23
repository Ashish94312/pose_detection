# How to Add a New Pose Detection Model

This guide explains how to add a new pose detection model to the system. The architecture is fully modular, so adding a new model requires minimal changes to existing code.

## Overview

The system uses a **model registry** pattern where models are registered with:
- Configuration
- Metadata
- Model class (extends `BasePoseModel`)
- Handler factory (optional, for custom inference logic)
- Drawing handler (optional, for custom rendering)

## Step-by-Step Guide

### 1. Create Your Model Class

Create a new model class that extends `BasePoseModel`:

```javascript
// src/models/MyNewModel.js
import { BasePoseModel } from './poseModelFactory';

export class MyNewModel extends BasePoseModel {
  async load() {
    // Initialize your model here
    // Load model files, set up inference engine, etc.
    this.model = await loadYourModel(this.config);
    this.isLoaded = true;
    return true;
  }

  async detect(video, timestamp) {
    // Run inference on video frame
    // Return landmarks in standard format: [{x, y, z, visibility}, ...]
    if (!this.model || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return null;
    }

    const landmarks = await this.model.detect(video);
    // Convert to standard format
    return landmarks.map(landmark => ({
      x: landmark.x,        // Normalized 0-1
      y: landmark.y,        // Normalized 0-1
      z: landmark.z || 0,   // Optional 3D
      visibility: landmark.visibility || 1.0,
    }));
  }

  dispose() {
    // Clean up resources
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
  }
}
```

### 2. Create Model Configuration

Add your model configuration in `src/config/poseConfig.js` or create a separate config file:

```javascript
export const MY_NEW_MODEL_CONFIG = {
  modelType: 'mynewmodel',
  modelPath: '/models/mynewmodel/model.json',
  // Add any other configuration your model needs
  confidenceThreshold: 0.5,
};
```

### 3. Create Handler Factory (Optional)

If your model needs custom inference logic (different from BlazePose/MoveNet), create a handler factory:

```javascript
// src/hooks/modelHandlers.js or create new file

export const createMyNewModelHandler = (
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
  isRunningRef // Optional
) => {
  return async (video, canvas, ctx, currentFps) => {
    // Custom inference logic
    // See createBlazePoseHandler or createMoveNetHandler for examples
    // Must call processLandmarks() at the end
  };
};
```

If your model works similarly to BlazePose or MoveNet, you can reuse their handlers.

### 4. Register Your Model

Register your model in a new file or add to `src/models/registerDefaultModels.js`:

```javascript
// src/models/registerMyNewModel.js
import { registerModel, MY_NEW_MODEL_CONFIG } from '../config/poseConfig';
import { MyNewModel } from './MyNewModel';
import { createMyNewModelHandler } from '../hooks/modelHandlers'; // Optional

registerModel('mynewmodel', MY_NEW_MODEL_CONFIG, {
  name: 'My New Model',
  provider: 'YourProvider',
  keypoints: 17, // Number of keypoints your model outputs
  has3D: false,
  hasWorldLandmarks: false,
  description: 'Description of your model',
}, MyNewModel, createMyNewModelHandler); // Handler is optional
```

### 5. Import Registration

Make sure your registration file is imported so models are registered on app load:

```javascript
// In src/models/poseModelFactory.js or src/index.js
import './registerMyNewModel';
```

### 6. Update Pose Schema (if needed)

If your model has a different number of keypoints or different landmark structure, you may need to update `src/utils/poseSchema.js`:

- Update `extractJoints()` to handle your model's landmark format
- Update `hasValidPoseData()` if needed
- The system automatically detects model type by landmark count, but you can add explicit support

### 7. Update Pose Drawing (if needed)

If your model needs custom drawing (different skeleton connections), update `src/utils/poseDrawing.js`:

- Add connections for your model in `getPoseConnections()`
- Or register a custom drawing handler when registering your model

## Example: Complete Registration

```javascript
// src/models/registerMyNewModel.js
import { registerModel } from '../config/poseConfig';
import { MyNewModel } from './MyNewModel';
import { createMyNewModelHandler } from '../hooks/modelHandlers';

const MY_NEW_MODEL_CONFIG = {
  modelType: 'mynewmodel',
  modelPath: '/models/mynewmodel/model.json',
  confidenceThreshold: 0.5,
};

registerModel('mynewmodel', MY_NEW_MODEL_CONFIG, {
  name: 'My New Model',
  provider: 'Custom',
  keypoints: 17,
  has3D: false,
  hasWorldLandmarks: false,
  description: 'My custom pose detection model',
}, MyNewModel, createMyNewModelHandler);

// Import in src/models/poseModelFactory.js:
// import './registerMyNewModel';
```

## Model Requirements

Your model class must:

1. **Extend `BasePoseModel`**
2. **Implement `load()`** - Initialize and load the model
3. **Implement `detect(video, timestamp)`** - Return landmarks in standard format:
   ```javascript
   [
     { x: 0.5, y: 0.5, z: 0, visibility: 0.9 },
     // ... more landmarks
   ]
   ```
4. **Implement `dispose()`** - Clean up resources (optional but recommended)

## Handler Requirements

Your handler factory should:

1. **Return a function** that takes `(video, canvas, ctx, currentFps)`
2. **Call `processLandmarks()`** with processed landmarks
3. **Handle detection logic** specific to your model (sync vs async, etc.)

## Testing

After adding your model:

1. It should appear in the ModelSelector dropdown
2. It should load when selected
3. It should detect poses and display them
4. All features (angles, jump detection, etc.) should work automatically

## Notes

- The system automatically handles:
  - Model switching
  - Angle calculations (if landmarks match standard format)
  - Jump detection (works with any model)
  - Smoothing
  - Pose data publishing

- You only need to customize:
  - Model loading/detection logic
  - Handler logic (if different from defaults)
  - Drawing (if different skeleton structure)

