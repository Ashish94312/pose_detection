# Pose Detection System Architecture

```mermaid
graph TB
    %% Entry Point
    App[App.js<br/>Main React Component]
    
    %% Hooks Layer
    App -->|uses| usePoseDetection[usePoseDetection Hook<br/>Model Management & Inference Loop]
    App -->|uses| useVideoStream[useVideoStream Hook<br/>Camera Stream Management]
    
    %% Video Stream Flow
    useVideoStream -->|provides| videoRef[Video Element<br/>Camera Feed]
    videoRef -->|feeds| usePoseDetection
    
    %% Model Registry & Factory
    usePoseDetection -->|queries| poseConfig[poseConfig.js<br/>Model Registry<br/>- registerModel<br/>- getModelConfig<br/>- getModelMetadata]
    usePoseDetection -->|creates| poseModelFactory[poseModelFactory.js<br/>- BasePoseModel<br/>- createPoseModel<br/>- BlazePoseModel<br/>- MoveNetModel<br/>- HolisticModel<br/>- BlazePoseFaceModel]
    
    %% Model Registration
    registerDefaultModels[registerDefaultModels.js<br/>Registers Default Models] -->|registers| poseConfig
    
    %% Handler System
    usePoseDetection -->|gets| modelHandlers[modelHandlers.js<br/>- getHandlerForModel<br/>- createBlazePoseHandler<br/>- createMoveNetHandler<br/>- createHolisticHandler<br/>- createBlazePoseFaceHandler]
    modelHandlers -->|uses| processLandmarks[processLandmarks<br/>Common Processing Logic]
    
    %% Model-Specific Handlers
    processLandmarks -->|calls| smoothing[smoothing.js<br/>- AngleSmoother<br/>- LandmarkSmoother<br/>Kalman/EMA Smoothing]
    processLandmarks -->|calls| poseAngles[poseAngles.js<br/>- calculateAllAngles<br/>- calculateAllOrientations]
    processLandmarks -->|calls| poseSchema[poseSchema.js<br/>- createPoseData<br/>Standardized Format]
    processLandmarks -->|publishes| pubsub[pubsub.js<br/>posePubSub<br/>Pub/Sub System]
    
    %% Drawing System
    usePoseDetection -->|calls| drawPoseForModel[drawPoseForModel<br/>Model-Specific Drawing]
    drawPoseForModel -->|uses| poseDrawing[poseDrawing.js<br/>- drawPose<br/>- drawSkeleton<br/>- drawKeypoints]
    
    %% Jump Detection
    pubsub -->|subscribes| jumpDetector[jumpDetector.js<br/>JumpDetector<br/>FSM: GROUNDED → TAKEOFF →<br/>AIRBORNE → LANDING]
    jumpDetector -->|updates| JumpWidgets[JumpWidgets.js<br/>UI Component]
    
    %% UI Components
    App -->|renders| ModelSelector[ModelSelector<br/>Lists Registered Models]
    App -->|renders| VideoCanvas[VideoCanvas<br/>Displays Video + Pose Overlay]
    App -->|renders| AngleDisplay[AngleDisplay<br/>Shows Calculated Angles]
    App -->|renders| JumpWidgets
    App -->|renders| StatusDisplay[StatusDisplay<br/>Model Status & FPS]
    App -->|renders| Controls[Controls<br/>Start/Stop Buttons]
    App -->|renders| ResolutionSelector[ResolutionSelector<br/>Video Resolution]
    App -->|renders| PerformanceProfiler[PerformanceProfiler<br/>Performance Metrics]
    
    %% Model Registry Queries
    ModelSelector -->|queries| poseConfig
    
    %% Data Flow
    poseModelFactory -->|loads| modelFiles[Model Files<br/>- .task files<br/>- .tflite files<br/>- .json files]
    
    %% Inference Loop
    usePoseDetection -->|runs| inferenceLoop[Inference Loop<br/>requestAnimationFrame<br/>- Process video frame<br/>- Run model detection<br/>- Draw pose overlay]
    inferenceLoop -->|uses| modelHandlers
    inferenceLoop -->|draws on| canvas[Canvas Element<br/>Pose Overlay]
    
    %% Styling
    classDef entryPoint fill:#e1f5ff,stroke:#01579b,stroke-width:3px
    classDef hook fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
    classDef registry fill:#fff3e0,stroke:#e65100,stroke-width:2px
    classDef factory fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px
    classDef handler fill:#fce4ec,stroke:#880e4f,stroke-width:2px
    classDef util fill:#e0f2f1,stroke:#004d40,stroke-width:2px
    classDef component fill:#fff9c4,stroke:#f57f17,stroke-width:2px
    classDef data fill:#f1f8e9,stroke:#33691e,stroke-width:2px
    
    class App entryPoint
    class usePoseDetection,useVideoStream hook
    class poseConfig,registerDefaultModels registry
    class poseModelFactory,modelFiles factory
    class modelHandlers,processLandmarks,drawPoseForModel handler
    class smoothing,poseAngles,poseSchema,pubsub,poseDrawing util
    class ModelSelector,VideoCanvas,AngleDisplay,JumpWidgets,StatusDisplay,Controls,ResolutionSelector,PerformanceProfiler component
    class videoRef,canvas,inferenceLoop data
```

## Architecture Layers

### 1. **Entry Layer** (App.js)
- Main React component orchestrating the entire application
- Manages UI state and component composition

### 2. **Hooks Layer**
- **usePoseDetection**: Manages model lifecycle, inference loop, and pose data processing
- **useVideoStream**: Handles camera stream acquisition and management

### 3. **Model Registry Layer** (poseConfig.js)
- Central registry storing all registered models
- Provides configuration, metadata, model classes, and handlers
- Supports dynamic model registration without code changes

### 4. **Model Factory Layer** (poseModelFactory.js)
- **BasePoseModel**: Abstract base class for all models
- **Concrete Models**: BlazePoseModel, MoveNetModel, HolisticModel, BlazePoseFaceModel
- **Factory Function**: createPoseModel() creates instances from registry

### 5. **Handler Layer** (modelHandlers.js)
- Model-specific inference handlers
- Common processing logic (processLandmarks)
- Handles smoothing, angle calculation, and data publishing

### 6. **Utility Layer**
- **smoothing.js**: Kalman/EMA smoothing for landmarks and angles
- **poseAngles.js**: Angle and orientation calculations
- **poseSchema.js**: Standardized pose data format
- **pubsub.js**: Pub/Sub system for decoupled data flow
- **poseDrawing.js**: Drawing utilities for pose visualization

### 7. **Feature Layer**
- **jumpDetector.js**: Jump detection using FSM (Finite State Machine)
- Subscribes to pose data via pubsub
- Updates UI components with jump statistics

### 8. **UI Component Layer**
- React components for user interface
- ModelSelector dynamically queries registry
- VideoCanvas displays video with pose overlay
- Various display components for angles, jumps, status, etc.

## Data Flow

1. **Initialization**:
   - `registerDefaultModels.js` registers models in `poseConfig.js`
   - `App.js` initializes `usePoseDetection` hook
   - Hook queries registry and creates model via factory

2. **Video Processing**:
   - `useVideoStream` provides video feed
   - `usePoseDetection` runs inference loop
   - Model-specific handler processes each frame

3. **Pose Processing**:
   - Handler calls `processLandmarks()`
   - Smoothing applied to landmarks/angles
   - Angles and orientations calculated
   - Pose data published via pubsub

4. **Feature Detection**:
   - `jumpDetector.js` subscribes to pose data
   - FSM processes data to detect jumps
   - UI components receive updates

5. **Rendering**:
   - Pose overlay drawn on canvas
   - UI components display calculated data
   - Performance metrics tracked

## Key Design Patterns

- **Registry Pattern**: Central model registry for extensibility
- **Factory Pattern**: Model creation via factory function
- **Strategy Pattern**: Model-specific handlers
- **Observer Pattern**: Pub/Sub for decoupled communication
- **Template Method**: BasePoseModel defines interface
- **Hook Pattern**: React hooks for state management

