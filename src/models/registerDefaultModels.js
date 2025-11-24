/**
 * Register default models with the model registry
 * This file initializes the default models (BlazePose and MoveNet)
 */

import { registerModel, BLAZEPOSE_CONFIG, MOVENET_CONFIG, MEDIAPIPE_HOLISTIC_CONFIG, BLAZEPOSE_LITE, BLAZEPOSE_FACE_CONFIG } from '../config/poseConfig';
import { BlazePoseModel, MoveNetModel, HolisticModel, BlazePoseFaceModel } from './poseModelFactory';
import { createBlazePoseHandler, createMoveNetHandler, createHolisticHandler, createBlazePoseFaceHandler } from '../hooks/modelHandlers';

// Import this file to register default models
// This ensures models are registered when the module loads

// Register BlazePose with handler factory
registerModel('blazepose', BLAZEPOSE_CONFIG, {
  name: 'BlazePose GHUM',
  provider: 'MediaPipe',
  keypoints: 33,
  has3D: true,
  hasWorldLandmarks: true,
  description: 'High accuracy 3D pose estimation with 33 keypoints',
}, BlazePoseModel, createBlazePoseHandler);

// Register MoveNet with handler factory
registerModel('movenet', MOVENET_CONFIG, {
  name: 'MoveNet Lightning',
  provider: 'TensorFlow.js',
  keypoints: 17,
  has3D: false,
  hasWorldLandmarks: false,
  description: 'Fast 2D pose estimation with 17 keypoints',
}, MoveNetModel, createMoveNetHandler);


// Register BlazePose Lite with handler factory (using MediaPipe task file)
registerModel('blazepose_lite', BLAZEPOSE_LITE, {
  name: 'BlazePose Lite',
  provider: 'MediaPipe',
  keypoints: 33,
  has3D: true,
  hasWorldLandmarks: true,
  description: 'Lightweight 3D pose estimation with 33 keypoints',
}, BlazePoseModel, createBlazePoseHandler);

// Register MediaPipe Holistic with handler factory
registerModel('holistic', MEDIAPIPE_HOLISTIC_CONFIG, {
  name: 'MediaPipe Holistic',
  provider: 'MediaPipe',
  keypoints: 543, // pose (33) + face (468) + leftHand (21) + rightHand (21)
  has3D: true,
  hasWorldLandmarks: false,
  description: 'Complete body, face, and hand detection with 543 landmarks',
}, HolisticModel, createHolisticHandler);


registerModel('blazepose_face', BLAZEPOSE_FACE_CONFIG, {
  name: 'BlazeFace',
  provider: 'MediaPipe',
  keypoints: 6, // BlazeFace returns 6 face landmarks (not 468 - that's Face Mesh)
  has3D: true,
  hasWorldLandmarks: false,
  description: 'Face detection with 6 key landmarks',
}, BlazePoseFaceModel, createBlazePoseFaceHandler);