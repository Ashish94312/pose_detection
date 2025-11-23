# Modular Model Architecture

## Overview

The pose detection system is now fully modular, allowing you to add any number of models without modifying core functionality. All existing features (angles, orientations, jump detection, drawing, etc.) work automatically with any registered model.

## Architecture Components

### 1. Model Registry (`src/config/poseConfig.js`)

Central registry that stores all registered models with:
- **Configuration**: Model-specific settings
- **Metadata**: Name, provider, keypoints, description
- **Model Class**: Constructor for the model instance
- **Handler Factory**: Optional custom inference handler
- **Drawing Handler**: Optional custom drawing function

### 2. Model Factory (`src/models/poseModelFactory.js`)

- **BasePoseModel**: Abstract base class that all models extend
- **createPoseModel()**: Factory function that creates model instances from registry
- **getModelMetadata()**: Retrieves model metadata from registry

### 3. Model Registration (`src/models/registerDefaultModels.js`)

Registers default models (BlazePose, MoveNet) on app load. New models can be registered similarly.

### 4. Handler System (`src/hooks/modelHandlers.js`)

- **Handler Factories**: Create model-specific inference handlers
- **processLandmarks()**: Common processing logic (smoothing, angles, publishing)
- **getHandlerForModel()**: Retrieves appropriate handler for a model
- **drawPoseForModel()**: Model-specific drawing (with fallback to default)

### 5. Hook Integration (`src/hooks/usePoseDetection.js`)

Automatically works with any registered model:
- Loads models from registry
- Uses registered handlers
- Supports all features (angles, jump detection, etc.)

### 6. UI Components (`src/components/ModelSelector.js`)

Dynamically lists all registered models from the registry.

## How It Works

1. **Registration**: Models are registered with `registerModel()` in `registerDefaultModels.js` or custom registration files
2. **Discovery**: `getRegisteredModelTypes()` returns all available models
3. **Creation**: `createPoseModel()` creates instances using registered model classes
4. **Handling**: `getHandlerForModel()` returns appropriate handler (registered or default)
5. **Execution**: Handlers process frames and call `processLandmarks()` for common logic
6. **Drawing**: `drawPoseForModel()` uses registered drawing handler or defaults

## Adding a New Model

See `ADD_NEW_MODEL.md` for detailed instructions. Summary:

1. Create model class extending `BasePoseModel`
2. Create configuration object
3. Create handler factory (optional, can reuse existing)
4. Register with `registerModel()`
5. Import registration file

That's it! The model will automatically:
- Appear in ModelSelector
- Work with all features
- Support angles, jump detection, drawing, etc.

## Benefits

✅ **Zero Core Changes**: Add models without touching existing code  
✅ **Automatic Integration**: All features work with new models  
✅ **Type Safety**: Registry ensures models have required properties  
✅ **Flexibility**: Custom handlers and drawing for special cases  
✅ **Maintainability**: Clear separation of concerns  

## Current Models

- **BlazePose**: 33 keypoints, 3D, MediaPipe
- **MoveNet**: 17 keypoints, 2D, TensorFlow.js

Both are registered in `registerDefaultModels.js` and work with all features.

