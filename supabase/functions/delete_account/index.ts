/** [G4] 계정 삭제: 일기 사진과 프로필 사진까지 */
import { removeFiles } from '../_shared/photos.ts';
import { serveUserAction } from '../_shared/userAction.ts';

serveUserAction('delete_account', ['p_choices'], (uid) => removeFiles('avatars', [`${uid}.jpg`]));
