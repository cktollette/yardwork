import { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import LawnCameraScreen from './LawnCameraScreen';
import { finishCameraRequest, subscribeCameraRequests, type CameraRequest } from './lawnCamera';

/**
 * Mounted once in App.tsx: shows Klippa's camera full screen whenever
 * `takeLawnPhoto` asks for a photo, and hands back the answer (D-124).
 */
export default function LawnCameraHost() {
  const [request, setRequest] = useState<CameraRequest | null>(null);
  useEffect(() => subscribeCameraRequests(setRequest), []);
  return (
    <Modal
      visible={request !== null}
      animationType="slide"
      presentationStyle="fullScreen"
      supportedOrientations={['portrait']}
      onRequestClose={() => finishCameraRequest(undefined)}
    >
      {request !== null && (
        <LawnCameraScreen
          // A new request starts a fresh camera, never a frozen frame from the last one.
          key={String(request.resolve)}
          slot={request.slot}
          reference={request.reference}
          onDone={finishCameraRequest}
        />
      )}
    </Modal>
  );
}
