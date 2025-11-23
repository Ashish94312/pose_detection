import { useState, useEffect, useRef, useCallback } from 'react';
import { SMOOTHING_CONFIG, PERFORMANCE_CONFIG, RENDERER_CONFIG, getModelConfig, DEFAULT_MODEL, getModelHandlerFunction } from '../config/poseConfig';
import { createPoseModel, getModelMetadata } from '../models/poseModelFactory';
import { AngleSmoother, LandmarkSmoother } from '../utils/smoothing';
import { createBlazePoseHandler, createMoveNetHandler } from './modelHandlers';
import { getRenderer } from '../utils/poseRenderer';

/**
 * Custom hook for multi-model pose detection (BlazePose & Holistic)
 * @param {string} modelType - 'blazepose' or 'holistic' (default: DEFAULT_MODEL)
 * @returns {Object} Pose detection state and methods
 */
export const usePoseDetection = (modelType = DEFAULT_MODEL) => {
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState('');
  const [fps, setFps] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState(null);
  const [angles, setAngles] = useState(null);
  const [orientations, setOrientations] = useState(null);
  const [currentModelType, setCurrentModelType] = useState(modelType);
  
  const poseModelRef = useRef(null);
  const animationFrameRef = useRef(null);
  const lastTimeRef = useRef(0);
  const frameCountRef = useRef(0);
  const lastVideoTimeRef = useRef(-1);
  const isRunningRef = useRef(false);
  const angleSmootherRef = useRef(null);
  const orientationSmootherRef = useRef(null);
  const landmarkSmootherRef = useRef(null);
  const frameSkipCounterRef = useRef(0);
  const lastLandmarksRef = useRef(null);
  const lastAnglesRef = useRef(null);
  const lastOrientationsRef = useRef(null);
  const modelMetadataRef = useRef(null);
  const lastFpsRef = useRef(0);
  const poseRendererRef = useRef(null);
  const lastPoseDataRef = useRef(null); // Cache for continuous rendering
  
  // Initialize smoothers
  useEffect(() => {
    if (SMOOTHING_CONFIG.enabled) {
      angleSmootherRef.current = new AngleSmoother(
        SMOOTHING_CONFIG.method,
        SMOOTHING_CONFIG.alpha,
        SMOOTHING_CONFIG.kalmanAngleProcessNoise || SMOOTHING_CONFIG.kalmanProcessNoise || 0.001,
        SMOOTHING_CONFIG.kalmanAngleMeasurementNoise || SMOOTHING_CONFIG.kalmanMeasurementNoise || 0.25
      );
      // Also smooth orientations to reduce fluctuations
      orientationSmootherRef.current = new AngleSmoother(
        SMOOTHING_CONFIG.method,
        SMOOTHING_CONFIG.alpha,
        SMOOTHING_CONFIG.kalmanAngleProcessNoise || SMOOTHING_CONFIG.kalmanProcessNoise || 0.001,
        SMOOTHING_CONFIG.kalmanAngleMeasurementNoise || SMOOTHING_CONFIG.kalmanMeasurementNoise || 0.25
      );
      landmarkSmootherRef.current = new LandmarkSmoother(
        SMOOTHING_CONFIG.landmarkSmoothing,
        SMOOTHING_CONFIG.landmarkSmoothingMethod === 'kalman', // Use specified method for landmarks
        SMOOTHING_CONFIG.kalmanProcessNoise || 0.001, // Use config value or fallback
        SMOOTHING_CONFIG.kalmanMeasurementNoise || 0.4 // Use config value or fallback (higher = more smoothing)
      );
    }
  }, []);
  
  // Sync ref with state
  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  // Initialize pose detection model
  useEffect(() => {
    let isMounted = true;
    
    const initializeModel = async () => {
      try {
        setError(null);
        setIsModelLoaded(false);
        setIsLoading(true);
        setLoadingProgress('Initializing model...');
        
        // Clean up previous model state completely
        if (poseModelRef.current) {
          poseModelRef.current.dispose();
          poseModelRef.current = null;
        }
        
        // Reset all model-specific state to ensure clean separation
        lastLandmarksRef.current = null;
        lastAnglesRef.current = null;
        lastOrientationsRef.current = null;
        frameSkipCounterRef.current = 0;
        lastVideoTimeRef.current = -1;
        
        // Reset smoothers for clean state
        if (angleSmootherRef.current) {
          angleSmootherRef.current.reset();
        }
        if (orientationSmootherRef.current) {
          orientationSmootherRef.current.reset();
        }
        if (landmarkSmootherRef.current) {
          landmarkSmootherRef.current.reset();
        }
        
        // Clear state
        setAngles(null);
        setOrientations(null);
        
        // Get model configuration
        const config = getModelConfig(currentModelType);
        const modelMetadata = getModelMetadata(currentModelType);
        modelMetadataRef.current = modelMetadata;
        
        // Create renderer for this model type
        if (RENDERER_CONFIG.enabled) {
          try {
            poseRendererRef.current = getRenderer(currentModelType, {
              showSkeleton: RENDERER_CONFIG.showSkeleton,
              showKeypoints: RENDERER_CONFIG.showKeypoints,
              showLabels: RENDERER_CONFIG.showLabels,
              skeletonColor: RENDERER_CONFIG.skeletonColor,
              keypointColor: RENDERER_CONFIG.keypointColor,
              keypointRadius: RENDERER_CONFIG.keypointRadius,
              lineWidth: RENDERER_CONFIG.lineWidth,
              minVisibility: RENDERER_CONFIG.minVisibility,
            });
            if (process.env.NODE_ENV === 'development') {
              console.log('[usePoseDetection] Renderer created:', {
                modelType: currentModelType,
                hasRenderer: !!poseRendererRef.current,
                rendererType: poseRendererRef.current?.constructor?.name,
                connections: poseRendererRef.current?.connections?.length || 0,
              });
            }
          } catch (err) {
            console.error('[usePoseDetection] Error creating renderer:', err);
            poseRendererRef.current = null;
          }
        } else {
          poseRendererRef.current = null;
        }
        
        // Create model instance
        // Use worker for BlazePose if configured (default: true)
        // For other models, check config.useWorker or default to false
        const useWorker = (currentModelType === 'blazepose' && (config.useWorker !== false)) || 
                         (config.useWorker === true);
        
        // Use model name from metadata for loading message
        setLoadingProgress(`Loading ${modelMetadata.name || currentModelType} model...`);
        
        const model = createPoseModel(currentModelType, config, useWorker);
        
        // Load model
        setLoadingProgress('Downloading model files...');
        await model.load();
        
        setLoadingProgress('Model loaded successfully!');

        if (isMounted) {
          poseModelRef.current = model;
          setIsModelLoaded(true);
          setIsLoading(false);
          setLoadingProgress('');
          setCurrentModelType(currentModelType);
        }
      } catch (err) {
        console.error(`Error initializing ${currentModelType} model:`, err);
        if (isMounted) {
          const modelName = modelMetadataRef.current?.name || currentModelType;
          const errorMessage = `Failed to load ${modelName} model: ${err.message || 'Unknown error'}. ` +
            `Please check the browser console for more details.`;
          setError(errorMessage);
          setIsModelLoaded(false);
          setIsLoading(false);
          setLoadingProgress('');
        }
      }
    };

    initializeModel();
    
    return () => {
      isMounted = false;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (poseModelRef.current) {
        poseModelRef.current.dispose();
        poseModelRef.current = null;
      }
      // Clean up state on unmount
      lastLandmarksRef.current = null;
      lastAnglesRef.current = null;
      lastOrientationsRef.current = null;
      poseRendererRef.current = null;
    };
  }, [currentModelType]);
  
  // Update model when modelType prop changes
  useEffect(() => {
    if (modelType !== currentModelType) {
      setCurrentModelType(modelType);
    }
  }, [modelType, currentModelType]);

  // Calculate FPS - optimized to reduce state updates
  const updateFPS = useCallback((currentTime) => {
    frameCountRef.current++;
    
    if (lastTimeRef.current === 0) {
      lastTimeRef.current = currentTime;
      return;
    }
    
    const deltaTime = currentTime - lastTimeRef.current;
    if (deltaTime >= 1000) {
      // Calculate FPS: frames per second = (frameCount * 1000) / deltaTime
      // This formula correctly calculates FPS over the time period
      const currentFps = Math.round((frameCountRef.current * 1000) / deltaTime);
      
      // Only update state if FPS changed significantly (reduce unnecessary re-renders)
      // Update if difference is >= 2 FPS to avoid micro-updates
      if (Math.abs(currentFps - lastFpsRef.current) >= 2 || lastFpsRef.current === 0) {
        setFps(currentFps);
        lastFpsRef.current = currentFps;
      }
      
      // Reset for next measurement period
      frameCountRef.current = 0;
      lastTimeRef.current = currentTime;
    }
  }, []);

  // Run inference on video frame - uses model-specific handler
  const runInference = useCallback(async (video, canvas, ctx, currentFps) => {
    if (!poseModelRef.current || !video || video.readyState !== video.HAVE_ENOUGH_DATA) {
      return;
    }

    const videoTime = video.currentTime;
    if (videoTime !== lastVideoTimeRef.current) {
      lastVideoTimeRef.current = videoTime;
      
      // Process EVERY frame - no skipping for maximum jump detection accuracy
      // With poseDetectionInterval = 1, we process every single frame
      const detectionInterval = PERFORMANCE_CONFIG.poseDetectionInterval;
      const shouldRunDetection = frameSkipCounterRef.current % detectionInterval === 0;
      
      // With interval = 1, shouldRunDetection will always be true (every frame)
      // This ensures maximum responsiveness and no missed jumps
      frameSkipCounterRef.current++;
      
      // Use model-specific handler - check registry first, then fall back to defaults
      const customHandler = getModelHandlerFunction(currentModelType);
      
      if (customHandler) {
        // Use custom handler from registry
        await customHandler(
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
          poseRendererRef
        )(video, canvas, ctx, currentFps);
      } else {
        // Fall back to default handlers for built-in models
        const isBlazePose = currentModelType === 'blazepose';
        const isHolistic = currentModelType === 'holistic';
        const isMoveNet = currentModelType === 'movenet';

        if (isMoveNet) {
          // MoveNet handler (asynchronous detection, TensorFlow.js model)
          await createMoveNetHandler(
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
            poseRendererRef,
            lastPoseDataRef // Pass pose data cache for continuous rendering
          )(video, canvas, ctx, currentFps);
        } else if (isBlazePose || isHolistic) {
          // BlazePose and Holistic handlers (synchronous detection, MediaPipe models)
          await createBlazePoseHandler(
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
            poseRendererRef,
            lastPoseDataRef // Pass pose data cache for continuous rendering
          )(video, canvas, ctx, currentFps);
        } else {
          // Default to BlazePose handler for unknown models
          await createBlazePoseHandler(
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
            poseRendererRef,
            lastPoseDataRef // Pass pose data cache for continuous rendering
          )(video, canvas, ctx, currentFps);
        }
      }
    }
  }, [currentModelType]);

  // Start inference loop
  const startInferenceLoop = useCallback((video, canvas) => {
    if (!poseModelRef.current || !video || !canvas) {
      console.error('Cannot start inference loop: missing dependencies');
      return;
    }

    // Stop any existing loop
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    const ctx = canvas.getContext('2d');
    
    // Wait for video to have dimensions
    const setupCanvas = () => {
      const videoWidth = video.videoWidth;
      const videoHeight = video.videoHeight;
      
      if (videoWidth > 0 && videoHeight > 0) {
        canvas.width = videoWidth;
        canvas.height = videoHeight;
        startLoop();
      } else {
        // Retry after a short delay
        setTimeout(setupCanvas, 100);
      }
    };

    const startLoop = () => {
      isRunningRef.current = true;
      lastVideoTimeRef.current = -1;
      lastTimeRef.current = 0;
      frameCountRef.current = 0;
      frameSkipCounterRef.current = 0;
      lastLandmarksRef.current = null;
      lastAnglesRef.current = null;
      lastOrientationsRef.current = null;

        const processFrame = async (currentTime) => {
        if (!isRunningRef.current) {
          return;
        }

        // Always draw video frame first - use willReadFrequently: false for better performance
        if (video.readyState >= video.HAVE_CURRENT_DATA) {
          try {
            // Clear canvas and draw video frame
            // This ensures clean frame for pose overlay
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          } catch (err) {
            console.error('Error drawing video frame:', err);
          }
        }

        updateFPS(currentTime);
        
        // Run inference and wait for it to complete
        // This ensures pose overlay matches the current video frame, eliminating lag
        // The pose overlay will be drawn on top of the video frame
        // Even if detection is skipped, cached pose data will be rendered for continuity
        try {
          await runInference(video, canvas, ctx, fps);
        } catch (err) {
          console.error('Error in inference:', err);
        }
        
        // Ensure continuous rendering: if we have cached pose data but inference didn't render,
        // render it now for smooth continuous display
        if (poseRendererRef.current && lastPoseDataRef.current && canvas && ctx) {
          try {
            poseRendererRef.current.render(ctx, lastPoseDataRef.current, canvas.width, canvas.height);
          } catch (err) {
            // Silently fail - pose data might be stale
          }
        }
        
        animationFrameRef.current = requestAnimationFrame(processFrame);
      };

      animationFrameRef.current = requestAnimationFrame(processFrame);
    };

    // Start setup
    if (video.readyState >= video.HAVE_METADATA) {
      setupCanvas();
    } else {
      video.addEventListener('loadedmetadata', setupCanvas, { once: true });
    }
  }, [updateFPS, runInference, fps]);

  // Stop inference loop
  const stopInferenceLoop = useCallback(() => {
    isRunningRef.current = false;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    lastVideoTimeRef.current = -1;
    lastTimeRef.current = 0;
    frameCountRef.current = 0;
    setFps(0);
    setAngles(null);
    setOrientations(null);
    
    // Reset smoothers
    if (angleSmootherRef.current) {
      angleSmootherRef.current.reset();
    }
    if (orientationSmootherRef.current) {
      orientationSmootherRef.current.reset();
    }
    if (landmarkSmootherRef.current) {
      landmarkSmootherRef.current.reset();
    }
    
  }, []);

  return {
    isModelLoaded,
    isLoading,
    loadingProgress,
    fps,
    isRunning,
    setIsRunning,
    error,
    angles,
    orientations,
    startInferenceLoop,
    stopInferenceLoop,
    modelType: currentModelType,
    modelMetadata: modelMetadataRef.current,
  };
};

