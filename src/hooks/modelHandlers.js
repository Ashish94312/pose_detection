/**
 * Model-specific handlers - Separated logic for each pose detection model
 * Ensures models don't interfere with each other
 */

import { SMOOTHING_CONFIG } from '../config/poseConfig';
import { calculateAllAngles, calculateAllOrientations } from '../utils/poseAngles';
import { createPoseData } from '../utils/poseSchema';
import { posePubSub } from '../utils/pubsub';

/**
 * BlazePose-specific inference handler
 * Handles synchronous detection (MediaPipe)
 */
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
  poseRendererRef = null
) => {
  return async (video, canvas, ctx, currentFps) => {
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    let rawLandmarks = null;

    if (shouldRunDetection) {
      try {
        // BlazePose detection is synchronous (MediaPipe)
        rawLandmarks = await poseModelRef.current.detect(video, performance.now());
        
        if (rawLandmarks && rawLandmarks.length > 0) {
          lastLandmarksRef.current = rawLandmarks;
        } else {
          lastLandmarksRef.current = null;
        }
      } catch (err) {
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
      poseRendererRef?.current || null,
      canvas,
      ctx
    );
  };
};

/**
 * MoveNet-specific inference handler
 * Handles asynchronous detection (TensorFlow.js)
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
  isRunningRef,
  poseRendererRef = null
) => {
  return async (video, canvas, ctx, currentFps) => {
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    let rawLandmarks = lastLandmarksRef.current;

    if (shouldRunDetection) {
      // Wait for detection to complete to ensure pose overlay matches current video frame
      // This eliminates lag between video and pose overlay
      try {
        const detectedLandmarks = await poseModelRef.current.detect(video, performance.now());
        
        if (!isRunningRef.current) return; // Don't update if stopped
        
        if (detectedLandmarks && detectedLandmarks.length > 0) {
          lastLandmarksRef.current = detectedLandmarks;
          rawLandmarks = detectedLandmarks; // Use newly detected landmarks
        } else {
          lastLandmarksRef.current = null;
          rawLandmarks = null;
        }
      } catch (err) {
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
      poseRendererRef?.current || null,
      canvas,
      ctx
    );
  };
};

/**
 * Common landmark processing logic (shared between models)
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
  renderer = null,
  canvas = null,
  ctx = null
) => {
  if (!rawLandmarks || rawLandmarks.length === 0) {
    return null;
  }

  // Prepare landmarks for calculations
  let landmarksForCalculations = rawLandmarks;

  // Always smooth landmarks for angle/orientation calculations
  // Filter out null landmarks before smoothing (smoother can't handle nulls)
  if (landmarksForCalculations && SMOOTHING_CONFIG.enabled && landmarkSmootherRef.current) {
    // Filter out null/undefined landmarks before smoothing
    const validLandmarks = landmarksForCalculations.filter(l => l !== null && l !== undefined && typeof l === 'object' && typeof l.x === 'number' && typeof l.y === 'number');
    
    if (validLandmarks.length > 0) {
      // Smooth only valid landmarks
      const smoothedValid = landmarkSmootherRef.current.smooth(validLandmarks);
      
      // Reconstruct full array maintaining positions for Holistic (543 landmarks)
      // For Holistic, we need to map smoothed landmarks back to original positions
      if (landmarksForCalculations.length === 543) {
        // Holistic format: pose (0-32) + face (33-500) + leftHand (501-521) + rightHand (522-542)
        // Only smooth pose landmarks (first 33), keep face/hands as-is or null
        const smoothedPose = smoothedValid.slice(0, 33);
        const faceHands = landmarksForCalculations.slice(33);
        landmarksForCalculations = [...smoothedPose, ...faceHands];
      } else {
        // For other models, use smoothed landmarks directly
        landmarksForCalculations = smoothedValid;
      }
    }
    // If no valid landmarks, keep original (will fail validation later)
  }

  let smoothedAngles = lastAnglesRef.current;
  let smoothedOrientations = lastOrientationsRef.current;

  // Only calculate angles/orientations on detection frames
  if (shouldRunDetection) {
    const rawAngles = calculateAllAngles(landmarksForCalculations);
    const calculatedOrientations = calculateAllOrientations(landmarksForCalculations);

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
        
        // Render pose skeleton on canvas if renderer is available
        if (renderer && canvas && ctx) {
          try {
            renderer.render(ctx, poseData, canvas.width, canvas.height);
          } catch (err) {
            console.error('Error rendering pose:', err);
          }
        }
      }
    }
  }

  return null;
};

