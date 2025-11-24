/**
 * Model-specific handlers - Separated logic for each pose detection model
 * Ensures models don't interfere with each other
 */

import { SMOOTHING_CONFIG, getModelHandlerFactory, getModelDrawingHandler } from '../config/poseConfig';
import { drawPose } from '../utils/poseDrawing';
import { calculateAllAngles, calculateAllOrientations } from '../utils/poseAngles';
import { createPoseData } from '../utils/poseSchema';
import { posePubSub } from '../utils/pubsub';
import { performanceProfiler } from '../utils/performanceProfiler';

/**
 * BlazePose-specific inference handler
 * Handles synchronous detection (MediaPipe)
 * Can be used as a template for other model handlers
 */

export const createBlazePoseFaceHandler = (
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
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    let rawLandmarks = null;
    let timerId = null;

    if (shouldRunDetection) {
      timerId = performanceProfiler.start('modelHandlers.BlazePoseFace.detect');

      try {
        rawLandmarks = await poseModelRef.current.detect(video, performance.now());
        if (timerId) performanceProfiler.end(timerId, { landmarksCount: rawLandmarks?.length || 0 });

        if (rawLandmarks && rawLandmarks.length > 0) {
          lastLandmarksRef.current = rawLandmarks;
        } else {
          lastLandmarksRef.current = null;
        }
      } catch (err) {
        if (timerId) performanceProfiler.end(timerId, { error: err.message });
        console.error('Error running BlazePoseFace detection:', err);
        lastLandmarksRef.current = null;
        rawLandmarks = null;
      }
    } else {
      // Use cached landmarks on skipped frames
      rawLandmarks = lastLandmarksRef.current;
    }

    return processLandmarks(
      rawLandmarks,
      lastAnglesRef,
      lastOrientationsRef,
      angleSmootherRef,
      orientationSmootherRef,
      landmarkSmootherRef,
      setAngles,
      setOrientations,
    );
  };
};







export const createBlazePoseHandler = (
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
  isRunningRef // Optional, not used by BlazePose but kept for compatibility
) => {
  return async (video, canvas, ctx, currentFps) => {
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    let rawLandmarks = null;
    let timerId = null;

    if (shouldRunDetection) {
      timerId = performanceProfiler.start('modelHandlers.BlazePose.detect');
      try {
        // BlazePose detection is synchronous (MediaPipe)
        rawLandmarks = await poseModelRef.current.detect(video, performance.now());
        if (timerId) performanceProfiler.end(timerId, { landmarksCount: rawLandmarks?.length || 0 });
        
        if (rawLandmarks && rawLandmarks.length > 0) {
          lastLandmarksRef.current = rawLandmarks;
        } else {
          lastLandmarksRef.current = null;
        }
      } catch (err) {
        if (timerId) performanceProfiler.end(timerId, { error: err.message });
        console.error('Error running BlazePose detection:', err);
        lastLandmarksRef.current = null;
        rawLandmarks = null;
      }
    } else {
      // Use cached landmarks on skipped frames
      rawLandmarks = lastLandmarksRef.current;
    }

    return processLandmarks(
      rawLandmarks,
      lastAnglesRef,
      lastOrientationsRef,
      angleSmootherRef,
      orientationSmootherRef,
      landmarkSmootherRef,
      setAngles,
      setOrientations,
      modelMetadataRef,
      shouldRunDetection,
      currentFps,
      canvas,
      ctx
    );
  };
};

/**
 * Holistic-specific inference handler
 * Handles asynchronous detection (MediaPipe Holistic)
 * Similar to MoveNet but for Holistic model
 */
export const createHolisticHandler = (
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
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    let rawLandmarks = lastLandmarksRef.current;
    let timerId = null;

    if (shouldRunDetection) {
      timerId = performanceProfiler.start('modelHandlers.Holistic.detect');
      // Wait for detection to complete to ensure pose overlay matches current video frame
      try {
        const detectedLandmarks = await poseModelRef.current.detect(video, performance.now());
        if (timerId) performanceProfiler.end(timerId, { landmarksCount: detectedLandmarks?.length || 0 });
        
        if (!isRunningRef.current) return; // Don't update if stopped
        
        if (detectedLandmarks && detectedLandmarks.length > 0) {
          lastLandmarksRef.current = detectedLandmarks;
          rawLandmarks = detectedLandmarks; // Use newly detected landmarks
        } else {
          lastLandmarksRef.current = null;
          rawLandmarks = null;
        }
      } catch (err) {
        if (timerId) performanceProfiler.end(timerId, { error: err.message });
        console.error('Error running Holistic detection:', err);
        if (isRunningRef.current) {
          lastLandmarksRef.current = null;
          rawLandmarks = null;
        }
      }
    }

    // Process and draw with current landmarks (either newly detected or cached)
    return processLandmarks(
      rawLandmarks,
      lastAnglesRef,
      lastOrientationsRef,
      angleSmootherRef,
      orientationSmootherRef,
      landmarkSmootherRef,
      setAngles,
      setOrientations,
      modelMetadataRef,
      shouldRunDetection,
      currentFps,
      canvas,
      ctx
    );
  };
};

/**
 * MoveNet-specific inference handler
 * Handles asynchronous detection (TensorFlow.js)
 * Can be used as a template for other model handlers
 */
export const createMoveNetHandler = (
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
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    let rawLandmarks = lastLandmarksRef.current;
    let timerId = null;

    if (shouldRunDetection) {
      timerId = performanceProfiler.start('modelHandlers.MoveNet.detect');
      // Wait for detection to complete to ensure pose overlay matches current video frame
      // This eliminates lag between video and pose overlay
      try {
        const detectedLandmarks = await poseModelRef.current.detect(video, performance.now());
        if (timerId) performanceProfiler.end(timerId, { landmarksCount: detectedLandmarks?.length || 0 });
        
        if (!isRunningRef.current) return; // Don't update if stopped
        
        if (detectedLandmarks && detectedLandmarks.length > 0) {
          lastLandmarksRef.current = detectedLandmarks;
          rawLandmarks = detectedLandmarks; // Use newly detected landmarks
        } else {
          lastLandmarksRef.current = null;
          rawLandmarks = null;
        }
      } catch (err) {
        if (timerId) performanceProfiler.end(timerId, { error: err.message });
        console.error('Error running MoveNet detection:', err);
        if (isRunningRef.current) {
          lastLandmarksRef.current = null;
          rawLandmarks = null;
        }
      }
    }

    // Process and draw with current landmarks (either newly detected or cached)
    return processLandmarks(
      rawLandmarks,
      lastAnglesRef,
      lastOrientationsRef,
      angleSmootherRef,
      orientationSmootherRef,
      landmarkSmootherRef,
      setAngles,
      setOrientations,
      modelMetadataRef,
      shouldRunDetection,
      currentFps,
      canvas,
      ctx
    );
  };
};

export const createBlazePoseLiteHandler = (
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
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    let rawLandmarks = lastLandmarksRef.current;
    let timerId = null;

    if (shouldRunDetection) {
      timerId = performanceProfiler.start('modelHandlers.BlazePoseLite.detect');
      // Wait for detection to complete to ensure pose overlay matches current video frame
      // This eliminates lag between video and pose overlay
      try {
        const detectedLandmarks = await poseModelRef.current.detect(video, performance.now());
        if (timerId) performanceProfiler.end(timerId, { landmarksCount: detectedLandmarks?.length || 0 });
        
        if (!isRunningRef.current) return; // Don't update if stopped
        
        if (detectedLandmarks && detectedLandmarks.length > 0) {
          lastLandmarksRef.current = detectedLandmarks;
          rawLandmarks = detectedLandmarks; // Use newly detected landmarks
        } else {
          lastLandmarksRef.current = null;
          rawLandmarks = null;
        }
      } catch (err) {
        if (timerId) performanceProfiler.end(timerId, { error: err.message });
        console.error('Error running BlazePose Lite detection:', err);
        if (isRunningRef.current) {
          lastLandmarksRef.current = null;
          rawLandmarks = null;
        }
      }
    }

    // Process and draw with current landmarks (either newly detected or cached)
    return processLandmarks(
      rawLandmarks,
      lastAnglesRef,
      lastOrientationsRef,
      angleSmootherRef,
      orientationSmootherRef,
      landmarkSmootherRef,
      setAngles,
      setOrientations,
      modelMetadataRef,
      shouldRunDetection,
      currentFps,
      canvas,
      ctx
    );
  };
};

/**
 * Common landmark processing logic (shared between models)
  return processLandmarks(
    rawLandmarks,
    lastAnglesRef,
    lastOrientationsRef,
    angleSmootherRef,
    orientationSmootherRef,
    landmarkSmootherRef,
    setAngles,
    setOrientations,
    modelMetadataRef,
    shouldRunDetection,
    currentFps,
    canvas,
    ctx
  );
};
 */
const processLandmarks = (
  rawLandmarks,
  lastAnglesRef,
  lastOrientationsRef,
  angleSmootherRef,
  orientationSmootherRef,
  landmarkSmootherRef,
  setAngles,
  setOrientations,
  modelMetadataRef,
  shouldRunDetection,
  currentFps,
  canvas,
  ctx
) => {
  const timerId = performanceProfiler.start('modelHandlers.processLandmarks', { shouldRunDetection });
  
  if (!rawLandmarks || rawLandmarks.length === 0) {
    if (timerId) performanceProfiler.end(timerId, { skipped: true });
    return null;
  }

  // Prepare landmarks for drawing and calculations
  let landmarksForDrawing = rawLandmarks;
  let landmarksForCalculations = rawLandmarks;

  // Optionally smooth landmarks for drawing
  if (landmarksForDrawing && SMOOTHING_CONFIG.enabled && 
      SMOOTHING_CONFIG.smoothLandmarksForDrawing && landmarkSmootherRef.current) {
    landmarksForDrawing = landmarkSmootherRef.current.smooth(landmarksForDrawing);
  }

  // Always smooth landmarks for angle/orientation calculations
  if (landmarksForCalculations && SMOOTHING_CONFIG.enabled && landmarkSmootherRef.current) {
    landmarksForCalculations = landmarkSmootherRef.current.smooth(landmarksForCalculations);
  }

  let smoothedAngles = lastAnglesRef.current;
  let smoothedOrientations = lastOrientationsRef.current;

  // Only calculate angles/orientations on detection frames
  if (shouldRunDetection) {
    const rawAngles = calculateAllAngles(landmarksForCalculations);
    const calculatedOrientations = calculateAllOrientations(landmarksForCalculations);

    // Debug logging for angle calculation issues
    if (process.env.NODE_ENV === 'development') {
      if (!rawAngles && landmarksForCalculations && landmarksForCalculations.length > 0) {
        // Check why angles might be null
        const sampleLandmark = landmarksForCalculations[11]; // Left shoulder
        if (sampleLandmark) {
          console.warn('[modelHandlers] Angles calculation returned null', {
            landmarksCount: landmarksForCalculations.length,
            sampleLandmark: {
              x: sampleLandmark.x,
              y: sampleLandmark.y,
              z: sampleLandmark.z,
              visibility: sampleLandmark.visibility,
              isNormalized: sampleLandmark.x <= 1.0 && sampleLandmark.y <= 1.0,
            },
          });
        }
      }
    }

    // Apply angle smoothing
    smoothedAngles = rawAngles;
    if (SMOOTHING_CONFIG.enabled && angleSmootherRef.current && rawAngles) {
      smoothedAngles = angleSmootherRef.current.smoothAngles(rawAngles);
    }

    // Apply orientation smoothing
    smoothedOrientations = calculatedOrientations;
    if (SMOOTHING_CONFIG.enabled && orientationSmootherRef.current && calculatedOrientations) {
      smoothedOrientations = orientationSmootherRef.current.smoothOrientations(calculatedOrientations);
    }

    // Cache smoothed values
    lastAnglesRef.current = smoothedAngles;
    lastOrientationsRef.current = smoothedOrientations;
  }

  // Batch state updates - use requestAnimationFrame to batch updates and reduce re-renders
  // This prevents blocking the main thread during pose detection
  if (smoothedAngles || smoothedOrientations) {
    requestAnimationFrame(() => {
      if (smoothedAngles) {
        setAngles(smoothedAngles);
      }
      if (smoothedOrientations) {
        setOrientations(smoothedOrientations);
      }
    });
  }

  // Create and publish pose data
  // For jump detection: publish on every frame with landmarks (even if detection was skipped)
  // This ensures continuous jump detection even when frames are skipped for performance
  // For angles/orientations: only publish on detection frames (to avoid unnecessary calculations)
  const hasLandmarks = rawLandmarks && rawLandmarks.length > 0;
  const shouldPublishForAngles = shouldRunDetection && smoothedAngles && smoothedOrientations;
  
  // Always publish if we have landmarks (for jump detection), or if we have angles (for angle display)
  // This ensures jump detection receives continuous updates even when pose detection frames are skipped
  if (hasLandmarks || shouldPublishForAngles) {
    // Use smoothed landmarks for calculations if available, otherwise use raw landmarks
    // This ensures jump detection gets data even when angle calculations are skipped
    const landmarksToUse = landmarksForCalculations || rawLandmarks;
    
    if (landmarksToUse && landmarksToUse.length > 0) {
      // Always use current timestamp (performance.now()) even for cached landmarks
      // This ensures the jump detector sees continuous time progression
      const poseData = createPoseData(
        landmarksToUse,
        smoothedAngles || null,
        smoothedOrientations || null,
        performance.now(), // Always use current time, even for cached landmarks
        currentFps || 0,
        modelMetadataRef.current
      );

      if (poseData) {
        posePubSub.publish(poseData);
        // Debug: Log pose data publication for jump detection troubleshooting
        if (process.env.NODE_ENV === 'development') {
          const subscriberCount = posePubSub.getSubscriberCount();
          if (subscriberCount === 0) {
            console.warn('[modelHandlers] Pose data published but no subscribers (jump detector may not be subscribed)');
          }
        }
      } else {
        // Debug: Log why pose data wasn't created
        if (process.env.NODE_ENV === 'development') {
          console.warn('[modelHandlers] Failed to create pose data', {
            landmarksCount: landmarksToUse?.length || 0,
            hasAngles: !!smoothedAngles,
            hasOrientations: !!smoothedOrientations,
            shouldRunDetection,
          });
        }
      }
    }
  }

  // Return landmarks for drawing (drawing happens separately in processFrame)
  if (timerId) performanceProfiler.end(timerId, { hasAngles: !!smoothedAngles, hasOrientations: !!smoothedOrientations });
  return landmarksForDrawing;
};

/**
 * Model-specific drawing handler
 * Handles drawing with model-specific optimizations
 * Uses registered drawing handler if available, otherwise falls back to default
 */
export const drawPoseForModel = (landmarks, canvas, ctx, modelType) => {
  if (!landmarks || landmarks.length === 0) {
    return;
  }

  // Check if model has a custom drawing handler
  const customDrawingHandler = getModelDrawingHandler(modelType);
  if (customDrawingHandler) {
    customDrawingHandler(landmarks, canvas, ctx);
    return;
  }

  // Default drawing (drawPose automatically detects model type by landmark count)
  drawPose(landmarks, canvas, ctx);
};

/**
 * Get model-specific handler factory
 * Returns registered handler factory or default handler based on model type
 * Handlers are called with all parameters, and they can ignore unused ones
 */
export const getHandlerForModel = (modelType) => {
  // Check if model has a custom handler factory
  const customHandlerFactory = getModelHandlerFactory(modelType);
  if (customHandlerFactory) {
    return customHandlerFactory;
  }

  // Fall back to default handlers based on model type
  const normalizedType = modelType?.toLowerCase();
  if (normalizedType === 'blazepose') {
    return createBlazePoseHandler;
  } else if (normalizedType === 'movenet' || normalizedType === 'movenet-lightning') {
    return createMoveNetHandler;
  } else if (normalizedType === 'holistic') {
    return createHolisticHandler;
  }
  else if (normalizedType === 'blazepose_face') {
    return createBlazePoseFaceHandler;
  }

  // Default to BlazePose handler
  return createBlazePoseHandler;
};

