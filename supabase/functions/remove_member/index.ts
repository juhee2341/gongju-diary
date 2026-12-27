/** [E2] 내보내기 */
import { serveUserAction } from '../_shared/userAction.ts';

serveUserAction('remove_member', ['p_diary', 'p_user']);
