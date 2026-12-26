import { useEffect, useRef, useState } from 'react';
import { Alert, Modal } from 'react-native';
import LawnCameraScreen from './LawnCameraScreen';
import { finishCameraRequest, subscribeCameraRequests, type CameraRequest } from './lawnCamera';

/**
 * Mounted once in App.tsx: shows Klippa's camera full screen whenever
 * `takeLawnPhoto` asks for a photo, and hands back the answer (D-124).
 *
 * The last request stays drawn while the modal slides away, and a camera that
 * failed to start says so only once the modal is gone (an Alert raised during
 * a modal's dismissal can be lost on iOS).
 */
export default function LawnCameraHost() {
  // The open request (null once answered) and the one drawn, kept until dismissed.
  const [open, setOpen] = useState<CameraRequest | null>(null);
  const [drawn, setDrawn] = useState<CameraRequest | null>(null);
  const failed = useRef(false);

  useEffect(
    () =>
      subscribeCameraRequests((request) => {
        setOpen(request);
        if (request !== null) setDrawn(request);
      }),
    [],
  );

  const onDismiss = () => {
    setDrawn(null);
    if (failed.current) {
      failed.current = false;
      Alert.alert('Camera unavailable', 'Choose a photo from your library instead.');
    }
  };

  return (
    <Modal
      visible={open !== null}
      animationType="slide"
      presentationStyle="fullScreen"
      supportedOrientations={['portrait']}
      onRequestClose={() => finishCameraRequest(undefined)}
      onDismiss={onDismiss}
    >
      {drawn !== null && (
        <LawnCameraScreen
          key={drawn.id}
          slot={drawn.slot}
          reference={drawn.reference}
          onDone={finishCameraRequest}
          onFailed={() => {
            failed.current = true;
            finishCameraRequest(undefined);
          }}
        />
      )}
    </Modal>
  );
}
