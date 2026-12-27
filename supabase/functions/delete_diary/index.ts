/** [E3] 일기장 삭제 */
import { serveUserAction } from '../_shared/userAction.ts';

serveUserAction('delete_diary', ['p_diary']);
