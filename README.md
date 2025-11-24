# Pose Detection Application

A real-time, multi-model pose detection application built with React and MediaPipe. This application uses your webcam to detect and track human poses, calculate joint angles, measure biomechanical parameters, and includes advanced jump detection with ground reaction force analysis.

## 🚀 Quick Start

```bash
# 1. Navigate to project directory
cd pose_detection

# 2. Install dependencies
npm install

# 3. Start the application
npm start
```

Then open [http://localhost:3000](http://localhost:3000) in your browser and allow camera access when prompted.

## ✨ Key Features

- **Multi-Model Support**: Switch between BlazePose, MoveNet, MediaPipe Holistic, and more
- **Real-Time Pose Detection**: 60+ FPS pose tracking with smooth visualization
- **Joint Angle Calculation**: Real-time biomechanical angle measurements
- **Jump Detection**: FSM-based jump detection with height, airtime, and ground reaction force
- **Performance Monitoring**: Built-in FPS tracking and performance profiling
- **Modular Architecture**: Easy to extend with new models and features
- **Configurable Resolution**: Adjust video resolution for performance vs. accuracy trade-offs

## Prerequisites

Before you begin, ensure you have the following installed on your system:

- **Node.js** (version 14.0 or higher, LTS version recommended)
- **npm** (comes with Node.js)
- A modern web browser with camera access (Chrome, Firefox, Safari, or Edge)
- A webcam or camera device

### Installing Node.js

Download and install Node.js from [nodejs.org](https://nodejs.org/) (choose LTS version). Verify installation:
```bash
node --version
npm --version
```

## Setup Instructions

### 1. Get the Project

Clone or download the repository and navigate to the project directory:
```bash
cd pose_detection
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Start the Application

```bash
npm start
```

The application will open at [http://localhost:3000](http://localhost:3000). Grant camera permissions when prompted.

### 4. Access from Other Devices (Optional)

To access from other devices on the same network:

1. Find your computer's IP address:
   - **Windows:** `ipconfig` (look for IPv4 Address)
   - **macOS/Linux:** `ifconfig` or `ip addr show`

2. Start server with network access:
   ```bash
   # Windows (Command Prompt)
   set HOST=0.0.0.0 && npm start
   
   # Windows (PowerShell)
   $env:HOST="0.0.0.0"; npm start
   
   # macOS/Linux
   HOST=0.0.0.0 npm start
   ```

3. Access from other devices: `http://YOUR_IP_ADDRESS:3000`

## Available Scripts

### `npm start`

Runs the app in development mode. The page will reload automatically when you make changes. You may also see lint errors in the console.

**Note:** The app runs on `http://localhost:3000` by default. If port 3000 is in use, React will prompt you to use a different port.

### `npm test`

Launches the test runner in interactive watch mode. See the [running tests documentation](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder. It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include hashes. Your app is ready to be deployed!

See the [deployment documentation](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: This is a one-way operation. Once you `eject`, you can't go back!**

Ejects from Create React App, giving you full control over the configuration.

## 📋 Available Models

The application supports multiple pose detection models, each optimized for different use cases:

| Model | Provider | Keypoints | 3D Support | Best For |
|-------|----------|-----------|------------|----------|
| **BlazePose GHUM** | MediaPipe | 33 | ✅ Yes | High accuracy, 3D analysis |
| **BlazePose Lite** | MediaPipe | 33 | ✅ Yes | Fast 3D tracking (60+ FPS) |
| **MoveNet Lightning** | TensorFlow.js | 17 | ❌ No | Maximum speed, 2D only |
| **MediaPipe Holistic** | MediaPipe | 543 | ✅ Yes | Full body + face + hands |

Models can be switched in real-time without restarting the application. 

**Want to add your own model?** See our comprehensive guides:
- [ADD_NEW_MODEL.md](./ADD_NEW_MODEL.md) - Step-by-step guide to add a new pose detection model
- [ADD_FEATURES_TO_MODEL.md](./ADD_FEATURES_TO_MODEL.md) - Enable jump detection, angles, and other features
- [ADD_SKETCH_TO_MODEL.md](./ADD_SKETCH_TO_MODEL.md) - Add custom pose skeleton drawing/sketching

## 🎯 Features

### Real-Time Pose Detection
- **Multi-model support** with seamless switching
- **60+ FPS** performance on modern hardware
- **Smooth pose visualization** with customizable rendering
- **Real-time keypoint tracking** with visibility confidence scores

### Biomechanical Analysis
- **Joint angle calculation** for major body joints (knee, elbow, shoulder, hip, etc.)
- **Segment orientation** measurements
- **Real-time angle display** with color-coded feedback
- **Biomechanically accurate** calculations

### Advanced Jump Detection
- **FSM-based detection** (industry-standard approach)
- **Jump height measurement** in meters/centimeters
- **Airtime calculation** with millisecond precision
- **Ground reaction force (GRF)** analysis during landing
- **Zero false positives** with robust validation
- **Real-time force visualization** during jumps

See [Jump Detection Documentation](./src/jumpDetection/README.md) for detailed technical information.

### Performance & Monitoring
- **FPS tracking** in real-time
- **Performance profiler** for bottleneck identification
- **Configurable video resolution** (320x240 to 1280x720)
- **Optimized inference pipeline** for smooth operation

### User Interface
- **Model selector** with model metadata display
- **Resolution selector** for performance tuning
- **Status indicators** for model loading and streaming
- **Real-time metrics** display
- **Jump detection widgets** with customizable layout

## 🔧 Extending the Application

The application is designed to be easily extensible. Whether you want to add a new model, enable features, or customize drawing, we have comprehensive guides:

### Adding New Models
- **[ADD_NEW_MODEL.md](./ADD_NEW_MODEL.md)** - Complete guide to integrate a new pose detection model into the system. Learn how to:
  - Create model classes extending `BasePoseModel`
  - Register models in the model registry
  - Set up custom inference handlers
  - Configure model metadata and settings

### Adding Features to Models
- **[ADD_FEATURES_TO_MODEL.md](./ADD_FEATURES_TO_MODEL.md)** - Enable advanced features for any model:
  - **Jump Detection** - FSM-based jump detection with height and force analysis
  - **Angle Calculations** - Real-time joint angle measurements
  - **Orientations** - Segment orientation vectors
  - Automatic feature detection and custom configuration

### Customizing Pose Drawing
- **[ADD_SKETCH_TO_MODEL.md](./ADD_SKETCH_TO_MODEL.md)** - Add custom pose skeleton visualization:
  - Define skeleton connections
  - Set visibility thresholds
  - Create custom drawing handlers
  - Model-specific drawing styles

All guides include step-by-step instructions, code examples, and troubleshooting tips.

## Requirements

- **Node.js:** Version 14.0 or higher (LTS recommended)
- **RAM:** 4GB minimum, 8GB recommended
- **Browser:** Chrome 90+, Firefox 88+, Safari 14+, or Edge 90+
- **Camera:** Webcam or camera device with browser permissions

## Troubleshooting

### Camera Not Working
- Grant camera permissions in your browser settings
- Close other applications using the camera
- Try refreshing the page
- Check browser site settings for camera permissions

### Port Already in Use
```bash
# Windows (Command Prompt)
set PORT=3001 && npm start

# Windows (PowerShell)
$env:PORT=3001; npm start

# macOS/Linux
PORT=3001 npm start
```

### Installation Issues
```bash
# Clear cache and reinstall
npm cache clean --force
rm -rf node_modules package-lock.json
npm install
```

### Node.js Version Issues
Update Node.js to version 14.0 or higher from [nodejs.org](https://nodejs.org/)

## 🏗️ Architecture

The application uses a **modular, extensible architecture** that makes it easy to add new models and features:

- **Model Registry System**: Centralized model registration and discovery
- **Factory Pattern**: Dynamic model instantiation
- **Handler System**: Model-specific inference handlers with shared processing
- **Pub/Sub Pattern**: Decoupled communication between modules
- **Hook-based Design**: Reusable React hooks for pose detection logic

![Architecture Diagram](./architecutre.png)

See [MODULAR_ARCHITECTURE.md](./MODULAR_ARCHITECTURE.md) for detailed architecture documentation.

## 📁 Project Structure

```
pose_detection/
├── public/
│   ├── models/         # Model files (BlazePose, MoveNet, Holistic)
│   └── wasm/           # WebAssembly files for MediaPipe
├── src/
│   ├── components/     # React UI components
│   │   ├── AngleDisplay.js
│   │   ├── Controls.js
│   │   ├── ModelSelector.js
│   │   ├── VideoCanvas.js
│   │   └── ...
│   ├── config/         # Configuration and model registry
│   │   └── poseConfig.js
│   ├── hooks/          # Custom React hooks
│   │   ├── usePoseDetection.js
│   │   ├── useVideoStream.js
│   │   └── modelHandlers.js
│   ├── jumpDetection/  # Jump detection module (self-contained)
│   │   ├── jumpDetector.js
│   │   ├── JumpWidgets.js
│   │   └── README.md
│   ├── models/         # Model implementations
│   │   ├── poseModelFactory.js
│   │   └── registerDefaultModels.js
│   ├── utils/          # Utility functions
│   │   ├── poseAngles.js
│   │   ├── poseDrawing.js
│   │   ├── smoothing.js
│   │   └── ...
│   └── App.js          # Main application component
├── ADD_NEW_MODEL.md           # Guide for adding new models
├── ADD_FEATURES_TO_MODEL.md   # Guide for adding features (jump detection, angles, etc.)
├── ADD_SKETCH_TO_MODEL.md     # Guide for adding custom pose drawing/sketching
├── MODULAR_ARCHITECTURE.md    # Architecture documentation
└── README.md                  # This file
```

## 📚 Documentation

### Getting Started
- [Quick Start Guide](#-quick-start) - Get up and running in minutes
- [Setup Instructions](#setup-instructions) - Detailed setup guide

### Development Guides
- [ADD_NEW_MODEL.md](./ADD_NEW_MODEL.md) - How to add a new pose detection model
- [ADD_FEATURES_TO_MODEL.md](./ADD_FEATURES_TO_MODEL.md) - How to add features to models
- [ADD_SKETCH_TO_MODEL.md](./ADD_SKETCH_TO_MODEL.md) - How to add custom drawing/sketching
- [MODULAR_ARCHITECTURE.md](./MODULAR_ARCHITECTURE.md) - Architecture overview

### Feature Documentation
- [Jump Detection README](./src/jumpDetection/README.md) - Complete jump detection technical docs
- [POSE_DATA_SCHEMA.md](./POSE_DATA_SCHEMA.md) - Pose data structure documentation

### Testing
- [TESTING.md](./TESTING.md) - Testing guidelines and examples

## 🔧 Configuration

### Model Configuration
Models are configured in `src/config/poseConfig.js`. Each model can have:
- Model path and loading options
- Confidence thresholds
- Custom inference settings
- Drawing preferences

### Jump Detection Configuration
Jump detection parameters can be adjusted in `src/jumpDetection/jumpDetector.js`:
- Velocity thresholds
- Force calculation parameters
- FSM state transition timings
- Validation criteria

## 🎓 Use Cases

- **Sports Biomechanics**: Analyze movement patterns and joint angles
- **Fitness Training**: Track form and measure jump performance
- **Research**: Collect pose data for analysis
- **Rehabilitation**: Monitor movement quality and range of motion
- **Education**: Visualize human anatomy and biomechanics

## 🤝 Contributing

This project uses a modular architecture that makes it easy to contribute:

1. **Add a new model**: Follow [ADD_NEW_MODEL.md](./ADD_NEW_MODEL.md)
2. **Add features to models**: Follow [ADD_FEATURES_TO_MODEL.md](./ADD_FEATURES_TO_MODEL.md)
3. **Add custom drawing/sketching**: Follow [ADD_SKETCH_TO_MODEL.md](./ADD_SKETCH_TO_MODEL.md)
4. **Improve jump detection**: See [Jump Detection README](./src/jumpDetection/README.md)

## 📖 Learn More

- [Create React App Documentation](https://facebook.github.io/create-react-app/docs/getting-started)
- [React Documentation](https://reactjs.org/)
- [MediaPipe Documentation](https://developers.google.com/mediapipe)
- [TensorFlow.js Documentation](https://www.tensorflow.org/js)


