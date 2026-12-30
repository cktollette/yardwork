import { useAsyncResource } from '../components/useAsyncResource';
import { mowRepository } from '../mow/asyncStorageRepositories';
import { photoStore } from '../photos';
import { albumPhotos } from './albumPhotos';

/** The album, read on focus through the mow repository (D-135); missing files dropped. */
export function useAlbum() {
  return useAsyncResource(() =>
    mowRepository.listMows().then((sessions) => albumPhotos(sessions, (u) => photoStore.exists(u))),
  );
}
