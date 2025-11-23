# Modular Pose Sketch Renderer

A flexible, extensible rendering system for pose detection that works seamlessly with any model without requiring major code changes.

## Features

- **Modular Design**: Each model can have its own renderer with custom skeleton connections
- **Registry System**: Easy to register new renderers for new models
- **Configurable**: Customize colors, sizes, visibility thresholds, and more
- **Zero Code Changes**: Adding a new model automatically uses the appropriate renderer
- **Extensible**: Create custom renderers by extending `BasePoseRenderer`

## Quick Start

The renderer is automatically integrated into the pose detection system. No setup required!

### Default Behavior

By default, the renderer:
- Draws skeleton connections in green (`#00ff00`)
- Draws keypoints as red circles (`#ff0000`)
- Only renders joints with visibility >= 0.5
- Works automatically with all registered models

### Configuration

Configure the renderer in `src/config/poseConfig.js`:

```javascript
export const RENDERER_CONFIG = {
  showSkeleton: true,        // Draw skeleton connections
  showKeypoints: true,      // Draw keypoint circles
  showLabels: false,        // Show joint labels (debugging)
  skeletonColor: '#00ff00', // Skeleton line color
  keypointColor: '#ff0000', // Keypoint circle color
  keypointRadius: 4,        // Keypoint circle radius (pixels)
  lineWidth: 2,             // Skeleton line width (pixels)
  minVisibility: 0.5,        // Minimum visibility to render (0-1)
  enabled: true,            // Enable/disable rendering
};
```

## Architecture

### Base Renderer Class

All renderers extend `BasePoseRenderer`, which provides:
- Common rendering logic
- Skeleton connection drawing
- Keypoint drawing
- Visibility checking
- Configuration management

### Model-Specific Renderers

Each model has a renderer that defines:
- **Skeleton Connections**: Which joints connect to form the skeleton
- **Keypoint Names**: Names of joints (for labeling)
- **Custom Styling**: Model-specific colors or styles

### Registry System

Renderers are registered by model type, similar to the model registry:

```javascript
import { registerRenderer } from '../utils/poseRenderer';

registerRenderer('mymodel', (config) => new MyModelRenderer(config), {
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
});
```

## Adding a Custom Renderer

### Step 1: Create Renderer Class

```javascript
import { BasePoseRenderer } from '../utils/poseRenderer';

class MyModelRenderer extends BasePoseRenderer {
  constructor(config = {}) {
    super(config);
    
    // Define skeleton connections
    // Each connection is [startJoint, endJoint]
    this.connections = [
      ['leftShoulder', 'leftElbow'],
      ['leftElbow', 'leftWrist'],
      ['rightShoulder', 'rightElbow'],
      ['rightElbow', 'rightWrist'],
      // ... more connections
    ];
  }
}
```

### Step 2: Register Renderer

```javascript
import { registerRenderer } from '../utils/poseRenderer';

registerRenderer('mymodel', (config) => new MyModelRenderer(config), {
  // Default configuration
  skeletonColor: '#00ff00',
  keypointColor: '#ff0000',
});
```

### Step 3: That's It!

The renderer will automatically be used when your model is selected. No other code changes needed!

## Advanced Usage

### Custom Rendering Logic

Override methods in your renderer class:

```javascript
class CustomRenderer extends BasePoseRenderer {
  drawSkeleton(ctx, joints, canvasWidth, canvasHeight) {
    // Custom skeleton drawing logic
    // Call super.drawSkeleton() to use default, or implement your own
  }
  
  drawKeypoints(ctx, joints, canvasWidth, canvasHeight) {
    // Custom keypoint drawing logic
  }
}
```

### Dynamic Configuration

Update renderer configuration at runtime:

```javascript
const renderer = getRenderer('blazepose');
renderer.updateConfig({
  skeletonColor: '#ff00ff',
  showKeypoints: false,
});
```

### Conditional Rendering

Check joint visibility before rendering:

```javascript
class CustomRenderer extends BasePoseRenderer {
  isJointVisible(joint) {
    // Custom visibility logic
    return joint && joint.visibility > 0.7; // Higher threshold
  }
}
```

## Built-in Renderers

### BlazePoseRenderer

- **Model**: `blazepose`
- **Keypoints**: 33
- **Connections**: Full body skeleton including face

### MoveNetRenderer

- **Model**: `movenet`
- **Keypoints**: 17
- **Connections**: Standard 17-point skeleton

### HolisticRenderer

- **Model**: `holistic`
- **Keypoints**: 33 (pose landmarks)
- **Connections**: Same as BlazePose (uses BlazePose skeleton)

## Integration Points

The renderer is automatically called in the pose detection pipeline:

1. **Pose Detection**: Model detects landmarks
2. **Data Processing**: Landmarks are processed and standardized
3. **Pose Data Creation**: Standardized pose data is created
4. **Rendering**: Renderer draws skeleton on canvas
5. **Publishing**: Pose data is published to subscribers

## API Reference

### `BasePoseRenderer`

#### Constructor
```javascript
new BasePoseRenderer(config)
```

#### Methods

- `render(ctx, poseData, canvasWidth, canvasHeight)` - Main rendering method
- `drawSkeleton(ctx, joints, canvasWidth, canvasHeight)` - Draw skeleton connections
- `drawKeypoints(ctx, joints, canvasWidth, canvasHeight)` - Draw keypoint circles
- `isJointVisible(joint)` - Check if joint should be rendered
- `updateConfig(newConfig)` - Update renderer configuration

### Registry Functions

- `registerRenderer(modelType, factory, defaultConfig)` - Register a renderer
- `getRenderer(modelType, config)` - Get renderer instance
- `isRendererRegistered(modelType)` - Check if renderer is registered
- `getRegisteredRendererTypes()` - Get all registered renderer types

## Troubleshooting

### Renderer not drawing

1. Check `RENDERER_CONFIG.enabled` is `true`
2. Verify pose data has valid joints
3. Check joint visibility scores
4. Ensure canvas context is valid

### Wrong skeleton connections

1. Verify renderer is registered for your model type
2. Check `connections` array in your renderer class
3. Ensure joint names match pose data schema

### Performance issues

1. Disable keypoint rendering: `showKeypoints: false`
2. Increase `minVisibility` threshold
3. Reduce `keypointRadius` or `lineWidth`

## Examples

See `src/utils/poseRenderer.js` for complete examples of:
- BlazePoseRenderer
- MoveNetRenderer
- HolisticRenderer

## Future Enhancements

- 3D rendering support
- Custom rendering styles per joint
- Animation and transitions
- Multiple pose rendering
- Custom connection colors

