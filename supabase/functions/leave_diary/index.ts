/** [E3] 나가기 / 위임 후 나가기 */
import { serveUserAction } from '../_shared/userAction.ts';

serveUserAction('leave_diary', ['p_diary', 'p_transfer_to']);
