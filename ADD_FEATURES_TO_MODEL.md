# Adding Jump Detection & Features to Any Model

This guide explains how to enable jump detection, angle calculations, orientations, and other features for any pose detection model in the system.

## Table of Contents

1. [Overview](#overview)
2. [Automatic Feature Detection](#automatic-feature-detection)
3. [Quick Start](#quick-start)
4. [Feature Requirements](#feature-requirements)
5. [Adding Support for New Models](#adding-support-for-new-models)
6. [Jump Detection Setup](#jump-detection-setup)
7. [Angle Calculations Setup](#angle-calculations-setup)
8. [Orientations Setup](#orientations-setup)
9. [Joint Extraction Setup](#joint-extraction-setup)
10. [Examples](#examples)
11. [Troubleshooting](#troubleshooting)

---

## Overview

The system **automatically enables** most features for any registered model:

✅ **Jump Detection** - Works automatically if joints are extracted correctly  
✅ **Angle Calculations** - Works automatically if landmark indices match  
✅ **Orientations** - Works automatically if landmark indices match  
✅ **Pose Data Publishing** - Works automatically for all models  
✅ **Smoothing** - Works automatically for all models  

**You only need to configure:**
- Landmark indices (if your model uses different structure than MoveNet/BlazePose)
- Joint extraction (if your model has different landmark positions)

---

## Automatic Feature Detection

The system automatically detects model type by **landmark count**:

- **17 landmarks** → MoveNet structure
- **33 landmarks** → BlazePose structure  
- **543 landmarks** → Holistic structure (pose at 0-32)
- **Other counts** → Falls back to BlazePose structure

### How It Works

```javascript
// Automatic detection in poseAngles.js
const isMoveNet = landmarks.length === 17;
const INDICES = isMoveNet ? MOVENET_LANDMARK_INDICES : BLAZEPOSE_LANDMARK_INDICES;

// Automatic detection in poseSchema.js
const isMoveNet = landmarks.length === 17;
const isHolistic = landmarks.length === 543;
// Uses appropriate joint extraction based on count
```

**If your model matches one of these structures, everything works automatically!**

---

## Quick Start

### For Models Matching Existing Structures

If your model has:
- **17 landmarks** with MoveNet-style indices → ✅ Works automatically
- **33 landmarks** with BlazePose-style indices → ✅ Works automatically
- **543 landmarks** with Holistic-style structure → ✅ Works automatically

**No configuration needed!** Just register your model and all features work.

### For Models with Different Structures

If your model has different landmark indices or structure:

1. **Add landmark indices** (for angles/orientations)
2. **Add joint extraction** (for jump detection)
3. **Update validation** (if needed)

See [Adding Support for New Models](#adding-support-for-new-models) below.

---

## Feature Requirements

### 1. Jump Detection Requirements

**Required joints:**
- `leftAnkle` - Left ankle position
- `rightAnkle` - Right ankle position
- `leftHip` - Left hip position (for hip center calculation)
- `rightHip` - Right hip position (for hip center calculation)
- `nose` - Nose position (for scale calculation)

**Optional but recommended:**
- `leftShoulder`, `rightShoulder` - For better scale calculation
- All other joints - For better validation

**Landmark format:**
```javascript
{
  x: 0.5,        // Normalized 0-1 (required)
  y: 0.5,        // Normalized 0-1 (required)
  z: 0,          // Optional, 0 if not available
  visibility: 0.9, // Optional but recommended (0-1)
  visible: true  // Optional, true if visibility >= threshold
}
```

### 2. Angle Calculations Requirements

**Required landmarks:**
- Shoulders, elbows, wrists (for arm angles)
- Hips, knees, ankles (for leg angles)
- Shoulders and hips (for torso angle)

**Landmark indices must match:**
- Either MoveNet structure (17 landmarks)
- Or BlazePose structure (33 landmarks)
- Or you must define custom indices

### 3. Orientations Requirements

**Required landmarks:**
- Same as angles (shoulders, elbows, wrists, hips, knees, ankles)

**Works automatically if angles work.**

---

## Adding Support for New Models

### Step 1: Define Landmark Indices

If your model has different landmark indices, create a constants file:

```javascript
// src/utils/poseAngles.js

// Add your model's landmark indices
export const MY_MODEL_LANDMARK_INDICES = {
  // Face
  NOSE: 0,
  LEFT_EYE: 1,
  RIGHT_EYE: 2,
  LEFT_EAR: 3,
  RIGHT_EAR: 4,
  
  // Upper body
  LEFT_SHOULDER: 5,
  RIGHT_SHOULDER: 6,
  LEFT_ELBOW: 7,
  RIGHT_ELBOW: 8,
  LEFT_WRIST: 9,
  RIGHT_WRIST: 10,
  
  // Lower body
  LEFT_HIP: 11,
  RIGHT_HIP: 12,
  LEFT_KNEE: 13,
  RIGHT_KNEE: 14,
  LEFT_ANKLE: 15,
  RIGHT_ANKLE: 16,
};
```

### Step 2: Update Angle Calculations

Update `calculateAllAngles()` to support your model:

```javascript
// src/utils/poseAngles.js

export const calculateAllAngles = (landmarks) => {
  if (!landmarks || landmarks.length === 0) {
    return null;
  }
  
  // Detect model type
  const isMoveNet = landmarks.length === 17;
  const isMyModel = landmarks.length === 25; // Your model's count
  const isBlazePose = landmarks.length === 33;
  const isHolistic = landmarks.length === 543;
  
  // Select appropriate indices
  let INDICES;
  if (isMoveNet) {
    INDICES = MOVENET_LANDMARK_INDICES;
  } else if (isMyModel) {
    INDICES = MY_MODEL_LANDMARK_INDICES; // Your model
  } else if (isBlazePose || isHolistic) {
    INDICES = BLAZEPOSE_LANDMARK_INDICES;
  } else {
    // Default fallback
    INDICES = BLAZEPOSE_LANDMARK_INDICES;
  }
  
  // Rest of calculation uses INDICES automatically
  const leftHip = landmarks[INDICES.LEFT_HIP];
  const leftShoulder = landmarks[INDICES.LEFT_SHOULDER];
  // ... etc
};
```

### Step 3: Update Orientations

Update `calculateAllOrientations()` similarly:

```javascript
// src/utils/poseAngles.js

export const calculateAllOrientations = (landmarks) => {
  // Same detection logic as calculateAllAngles()
  const isMoveNet = landmarks.length === 17;
  const isMyModel = landmarks.length === 25;
  // ... etc
  
  let INDICES;
  if (isMoveNet) {
    INDICES = MOVENET_LANDMARK_INDICES;
  } else if (isMyModel) {
    INDICES = MY_MODEL_LANDMARK_INDICES;
  } else {
    INDICES = BLAZEPOSE_LANDMARK_INDICES;
  }
  
  // Rest uses INDICES automatically
};
```

### Step 4: Update Joint Extraction

Update `extractJoints()` in `src/utils/poseSchema.js`:

```javascript
// src/utils/poseSchema.js

const extractJoints = (landmarks) => {
  if (!landmarks || landmarks.length === 0) {
    return null;
  }

  const isMoveNet = landmarks.length === 17;
  const isMyModel = landmarks.length === 25; // Your model
  const isHolistic = landmarks.length === 543;
  
  if (isMoveNet) {
    // MoveNet extraction (existing)
    return { /* ... */ };
  } else if (isMyModel) {
    // Your model's joint extraction
    return {
      // Face
      nose: formatLandmark(landmarks[0]),
      leftEye: formatLandmark(landmarks[1]),
      rightEye: formatLandmark(landmarks[2]),
      
      // Upper body
      leftShoulder: formatLandmark(landmarks[5]),
      rightShoulder: formatLandmark(landmarks[6]),
      leftElbow: formatLandmark(landmarks[7]),
      rightElbow: formatLandmark(landmarks[8]),
      leftWrist: formatLandmark(landmarks[9]),
      rightWrist: formatLandmark(landmarks[10]),
      
      // Lower body - CRITICAL for jump detection
      leftHip: formatLandmark(landmarks[11]),
      rightHip: formatLandmark(landmarks[12]),
      leftKnee: formatLandmark(landmarks[13]),
      rightKnee: formatLandmark(landmarks[14]),
      leftAnkle: formatLandmark(landmarks[15]), // Required!
      rightAnkle: formatLandmark(landmarks[16]), // Required!
    };
  } else {
    // BlazePose/Holistic extraction (existing)
    return { /* ... */ };
  }
};
```

### Step 5: Update Validation

Update `hasValidPoseData()` if needed:

```javascript
// src/utils/poseSchema.js

const hasValidPoseData = (landmarks, angles) => {
  // Support your model's landmark count
  if (!landmarks || 
      (landmarks.length < 17 && 
       landmarks.length < 25 && // Your model
       landmarks.length < 33 && 
       landmarks.length !== 543)) {
    return false;
  }
  
  // Rest of validation...
};
```

---

## Jump Detection Setup

### How Jump Detection Works

Jump detection uses a **Finite State Machine (FSM)** with these states:

1. **GROUNDED** - Person is on the ground
2. **TAKEOFF** - Person is jumping up
3. **AIRBORNE** - Person is in the air
4. **LANDING** - Person is landing

### Key Components

#### 1. Ankle Position Tracking

Jump detection primarily uses **ankle positions**:

```javascript
// Jump detector gets ankle Y positions
const ankleData = getAnkleY(joints);
// Returns: { left: y, right: y, average: y, bothVisible: boolean }
```

**Required:** `leftAnkle` and `rightAnkle` joints must be extracted correctly.

#### 2. Vertical Velocity Calculation

```javascript
// Calculates velocity from hip center Y position changes
const verticalVelocity = calculateVerticalVelocity(poseData);
// Returns: velocity in m/s (converted from normalized coordinates)
```

**Required:** Hip center calculation (from `leftHip` and `rightHip`).

#### 3. Scale Calculation

Jump detection automatically calculates scale from person height:

```javascript
// Uses nose-to-ankle distance to estimate person height
const scale = calculateScaleFactor(poseData);
// Returns: { heightNormalized: 0.4, scale: 4.25, method: 'head-to-ankle' }
```

**Required:** `nose` and ankle joints.

### Automatic Setup

If your model extracts joints correctly, jump detection works automatically:

```javascript
// In your model handler, processLandmarks() automatically:
// 1. Extracts joints via extractJoints()
// 2. Creates pose data via createPoseData()
// 3. Publishes to posePubSub
// 4. Jump detector subscribes and processes automatically
```

### Manual Setup (if needed)

If you need custom jump detection logic:

```javascript
// In your custom handler
import { posePubSub } from '../utils/pubsub';
import { createPoseData } from '../utils/poseSchema';

// After detection
const poseData = createPoseData(
  landmarks,
  angles,
  orientations,
  performance.now(),
  currentFps,
  modelMetadata
);

if (poseData) {
  posePubSub.publish(poseData); // Jump detector receives this automatically
}
```

### Jump Detection Requirements Checklist

- [ ] `leftAnkle` joint extracted correctly
- [ ] `rightAnkle` joint extracted correctly
- [ ] `leftHip` and `rightHip` for hip center
- [ ] `nose` for scale calculation (optional but recommended)
- [ ] Landmarks in **normalized coordinates** (0-1)
- [ ] Timestamps provided (for velocity calculation)

---

## Angle Calculations Setup

### How Angle Calculations Work

Angles are calculated using **three-point angle calculation**:

```javascript
// Angle at joint B between segments A-B and B-C
const angle = calculateAngle(pointA, pointB, pointC);
// Returns: angle in degrees (0-180)
```

### Supported Angles

- **Left Shoulder** - Hip → Shoulder → Elbow
- **Left Elbow** - Shoulder → Elbow → Wrist
- **Right Shoulder** - Hip → Shoulder → Elbow
- **Right Elbow** - Shoulder → Elbow → Wrist
- **Left Hip** - Shoulder → Hip → Knee
- **Left Knee** - Hip → Knee → Ankle
- **Right Hip** - Shoulder → Hip → Knee
- **Right Knee** - Hip → Knee → Ankle
- **Torso** - Left Shoulder → Left Hip → Right Hip

### Automatic Setup

If your model's landmark indices match MoveNet or BlazePose, angles work automatically.

### Custom Setup

If your model has different indices:

1. **Define landmark indices** (see Step 1 above)
2. **Update `calculateAllAngles()`** (see Step 2 above)
3. **Update `calculateAllOrientations()`** (see Step 3 above)

### Angle Calculation Requirements Checklist

- [ ] Landmark indices defined for your model
- [ ] `calculateAllAngles()` updated to use your indices
- [ ] Required landmarks available: shoulders, elbows, wrists, hips, knees, ankles
- [ ] Landmarks in **normalized coordinates** (0-1)
- [ ] Visibility scores provided (for filtering low-confidence landmarks)

---

## Orientations Setup

### How Orientations Work

Orientations calculate **segment direction vectors**:

```javascript
// Orientation of segment from pointA to pointB
const orientation = calculateSegmentOrientation(pointA, pointB);
// Returns: { x, y, z, magnitude, angle }
```

### Supported Orientations

- **Left Upper Arm** - Shoulder → Elbow
- **Left Forearm** - Elbow → Wrist
- **Right Upper Arm** - Shoulder → Elbow
- **Right Forearm** - Elbow → Wrist
- **Left Thigh** - Hip → Knee
- **Left Shin** - Knee → Ankle
- **Right Thigh** - Hip → Knee
- **Right Shin** - Knee → Ankle
- **Torso** - Shoulder → Hip

### Automatic Setup

Orientations use the same landmark indices as angles, so if angles work, orientations work too.

### Custom Setup

Same as angles - update `calculateAllOrientations()` with your model's indices.

---

## Joint Extraction Setup

### How Joint Extraction Works

Joints are extracted from landmarks and used for:
- **Jump Detection** - Ankle positions, hip center
- **Scale Calculation** - Nose-to-ankle distance
- **Validation** - Check if pose is valid

### Standard Joint Structure

```javascript
{
  // Face
  nose: { x, y, z, visibility, visible },
  leftEye: { x, y, z, visibility, visible },
  rightEye: { x, y, z, visibility, visible },
  leftEar: { x, y, z, visibility, visible },
  rightEar: { x, y, z, visibility, visible },
  
  // Upper body
  leftShoulder: { x, y, z, visibility, visible },
  rightShoulder: { x, y, z, visibility, visible },
  leftElbow: { x, y, z, visibility, visible },
  rightElbow: { x, y, z, visibility, visible },
  leftWrist: { x, y, z, visibility, visible },
  rightWrist: { x, y, z, visibility, visible },
  
  // Lower body - CRITICAL for jump detection
  leftHip: { x, y, z, visibility, visible },
  rightHip: { x, y, z, visibility, visible },
  leftKnee: { x, y, z, visibility, visible },
  rightKnee: { x, y, z, visibility, visible },
  leftAnkle: { x, y, z, visibility, visible }, // Required!
  rightAnkle: { x, y, z, visibility, visible }, // Required!
}
```

### Automatic Extraction

If your model matches MoveNet (17) or BlazePose (33) structure, joint extraction works automatically.

### Custom Extraction

Update `extractJoints()` in `src/utils/poseSchema.js` (see Step 4 above).

### Critical Joints for Jump Detection

**Required:**
- `leftAnkle` - Must be extracted correctly
- `rightAnkle` - Must be extracted correctly

**Recommended:**
- `leftHip`, `rightHip` - For hip center (better velocity calculation)
- `nose` - For scale calculation
- `leftShoulder`, `rightShoulder` - For scale calculation fallback

---

## Examples

### Example 1: Model Matching BlazePose Structure (33 landmarks)

**No configuration needed!** Just register your model:

```javascript
registerModel('mymodel', config, {
  name: 'My Model',
  keypoints: 33, // Same as BlazePose
  // ...
}, MyModel, createBlazePoseHandler);
```

✅ Jump detection works automatically  
✅ Angles work automatically  
✅ Orientations work automatically  
✅ All features work!

### Example 2: Model with 25 Landmarks (Different Structure)

```javascript
// 1. Define indices
export const MY_MODEL_INDICES = {
  NOSE: 0,
  LEFT_SHOULDER: 5,
  RIGHT_SHOULDER: 6,
  LEFT_ELBOW: 7,
  RIGHT_ELBOW: 8,
  LEFT_WRIST: 9,
  RIGHT_WRIST: 10,
  LEFT_HIP: 11,
  RIGHT_HIP: 12,
  LEFT_KNEE: 13,
  RIGHT_KNEE: 14,
  LEFT_ANKLE: 15, // Critical for jump detection
  RIGHT_ANKLE: 16, // Critical for jump detection
};

// 2. Update calculateAllAngles()
const isMyModel = landmarks.length === 25;
if (isMyModel) {
  INDICES = MY_MODEL_INDICES;
}

// 3. Update extractJoints()
if (landmarks.length === 25) {
  return {
    leftAnkle: formatLandmark(landmarks[15]), // Required!
    rightAnkle: formatLandmark(landmarks[16]), // Required!
    // ... other joints
  };
}
```

### Example 3: Model with Hands (Like Holistic)

If your model has pose + hands:

```javascript
// Model structure: 33 pose + 21 left hand + 21 right hand = 75 landmarks

// In extractJoints(), only extract pose joints (0-32)
const extractJoints = (landmarks) => {
  if (landmarks.length === 75) {
    // Extract only pose section (indices 0-32)
    // Same as BlazePose extraction
    return {
      leftAnkle: formatLandmark(landmarks[27]), // Pose index 27
      rightAnkle: formatLandmark(landmarks[28]), // Pose index 28
      // ... other pose joints
    };
  }
};

// In calculateAllAngles(), use only pose landmarks (0-32)
export const calculateAllAngles = (landmarks) => {
  if (landmarks.length === 75) {
    // Use only pose section (0-32) for angles
    const poseLandmarks = landmarks.slice(0, 33);
    // Calculate angles from poseLandmarks using BlazePose indices
  }
};
```

### Example 4: Model with Different Ankle Indices

If your model has ankles at different indices:

```javascript
// Your model: ankles at indices 20 and 21 (not 27, 28)

// Update extractJoints()
if (landmarks.length === YOUR_COUNT) {
  return {
    // ... other joints
    leftAnkle: formatLandmark(landmarks[20]), // Your model's index
    rightAnkle: formatLandmark(landmarks[21]), // Your model's index
  };
}

// Update angle calculations if needed
export const MY_MODEL_INDICES = {
  // ... other indices
  LEFT_ANKLE: 20, // Your model's index
  RIGHT_ANKLE: 21, // Your model's index
};
```

---

## Troubleshooting

### Problem: Jump Detection Not Working

**Symptoms:**
- No jumps detected
- Jump count stays at 0
- No force/height calculations

**Solutions:**

1. **Check joint extraction:**
   ```javascript
   // Add debug logging
   console.log('Extracted joints:', extractJoints(landmarks));
   // Verify leftAnkle and rightAnkle are present
   ```

2. **Check landmark format:**
   ```javascript
   // Verify landmarks are normalized (0-1)
   console.log('Sample landmark:', landmarks[0]);
   // Should have: { x: 0.5, y: 0.5, z: 0, visibility: 0.9 }
   ```

3. **Check visibility:**
   ```javascript
   // Verify ankle visibility is above threshold
   const ankleData = getAnkleY(joints);
   console.log('Ankle data:', ankleData);
   // Should return object with left/right/average
   ```

4. **Check scale calculation:**
   ```javascript
   // Verify scale is being calculated
   // Check console for: "[JumpDetector] Scale calculated: X.XX m/unit"
   ```

### Problem: Angles Not Calculating

**Symptoms:**
- Angle display shows null/empty
- No angle values in console

**Solutions:**

1. **Check landmark indices:**
   ```javascript
   // Verify your model's indices match what's expected
   console.log('Landmark count:', landmarks.length);
   console.log('Using indices:', INDICES);
   ```

2. **Check landmark visibility:**
   ```javascript
   // Angles require visible landmarks
   // Check if required landmarks have visibility >= threshold
   console.log('Left shoulder visibility:', landmarks[INDICES.LEFT_SHOULDER]?.visibility);
   ```

3. **Check coordinate format:**
   ```javascript
   // Angles require normalized coordinates (0-1)
   // Verify coordinates are in correct range
   console.log('Sample coordinates:', {
     x: landmarks[0]?.x,
     y: landmarks[0]?.y,
     isNormalized: landmarks[0]?.x <= 1.0 && landmarks[0]?.y <= 1.0
   });
   ```

### Problem: Wrong Angle Values

**Symptoms:**
- Angles calculated but values seem wrong
- Angles don't match actual pose

**Solutions:**

1. **Verify landmark indices:**
   ```javascript
   // Make sure you're using correct indices for your model
   // Check your model's documentation for landmark order
   ```

2. **Check coordinate system:**
   ```javascript
   // Some models use y=0 at top, others at bottom
   // Verify coordinate system matches expected format
   ```

3. **Check landmark order:**
   ```javascript
   // Verify landmarks are in correct order
   // Some models might have different landmark sequences
   ```

### Problem: Orientations Not Working

**Solutions:**

1. **If angles work, orientations should work too**
   - Orientations use same indices as angles
   - Check angle calculation first

2. **Verify segment endpoints:**
   ```javascript
   // Orientations need two points per segment
   // Verify both endpoints are available and visible
   ```

### Problem: Scale Calculation Wrong

**Symptoms:**
- Jump height seems wrong
- Force values seem incorrect
- Scale value seems off

**Solutions:**

1. **Check person height estimation:**
   ```javascript
   // Scale uses nose-to-ankle distance
   // Verify nose and ankle joints are extracted correctly
   ```

2. **Check normalized coordinates:**
   ```javascript
   // Scale calculation assumes normalized coordinates
   // Verify landmarks are in 0-1 range
   ```

3. **Adjust estimated person height:**
   ```javascript
   // In jumpDetector.js config
   estimatedPersonHeight: 1.7, // Adjust if needed (in meters)
   ```

### Debug Checklist

- [ ] Landmarks are in normalized format (0-1)
- [ ] Required joints are extracted (ankles, hips, etc.)
- [ ] Landmark indices match your model's structure
- [ ] Visibility scores are provided
- [ ] Timestamps are provided (for velocity)
- [ ] Model is publishing pose data via `posePubSub`
- [ ] Jump detector is subscribed (check console for warnings)

---

## Best Practices

1. **Always use normalized coordinates** (0-1) for landmarks
2. **Provide visibility scores** - Helps filter low-confidence landmarks
3. **Extract all required joints** - Especially ankles for jump detection
4. **Test with different poses** - Ensure features work in various positions
5. **Document landmark indices** - Create constants file for your model
6. **Handle edge cases** - Check for null/undefined landmarks
7. **Use consistent coordinate system** - y=0 at top, y=1 at bottom (image coordinates)

---

## Feature Compatibility Matrix

| Feature | MoveNet (17) | BlazePose (33) | Holistic (543) | Custom Model |
|---------|--------------|----------------|----------------|--------------|
| **Jump Detection** | ✅ Auto | ✅ Auto | ✅ Auto | ⚠️ Needs joint extraction |
| **Angles** | ✅ Auto | ✅ Auto | ✅ Auto | ⚠️ Needs indices |
| **Orientations** | ✅ Auto | ✅ Auto | ✅ Auto | ⚠️ Needs indices |
| **Drawing** | ✅ Auto | ✅ Auto | ✅ Auto | ⚠️ Needs connections |
| **Smoothing** | ✅ Auto | ✅ Auto | ✅ Auto | ✅ Auto |
| **Pose Data** | ✅ Auto | ✅ Auto | ✅ Auto | ⚠️ Needs joint extraction |

**Legend:**
- ✅ Auto - Works automatically
- ⚠️ Needs X - Requires configuration

---

## Quick Reference

### Required Landmark Format
```javascript
{ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }
```

### Required Joints for Jump Detection
```javascript
{ leftAnkle, rightAnkle, leftHip, rightHip, nose }
```

### Required Landmarks for Angles
```javascript
// Arms: shoulders, elbows, wrists
// Legs: hips, knees, ankles
// Torso: shoulders, hips
```

### Key Functions
- `extractJoints(landmarks)` - Extract joints from landmarks
- `calculateAllAngles(landmarks)` - Calculate all joint angles
- `calculateAllOrientations(landmarks)` - Calculate segment orientations
- `createPoseData(landmarks, angles, orientations, ...)` - Create pose data
- `posePubSub.publish(poseData)` - Publish for jump detection

### Key Files
- `src/utils/poseSchema.js` - Joint extraction, pose data creation
- `src/utils/poseAngles.js` - Angle/orientation calculations
- `src/jumpDetection/jumpDetector.js` - Jump detection logic
- `src/hooks/modelHandlers.js` - Model handlers (calls processLandmarks)

---

## Need Help?

- Check existing models for examples
- See `ADD_NEW_MODEL.md` for general model integration
- See `ADD_SKETCH_TO_MODEL.md` for drawing setup
- Review `MODULAR_ARCHITECTURE.md` for system architecture
- Check `JUMP_DETECTION_VERIFICATION.md` for jump detection details

