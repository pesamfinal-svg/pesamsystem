import { GoogleAuthProvider } from 'firebase/auth';
import { auth, db, storage } from '@/lib/firebase/config';

export { auth, db, storage };
export const googleProvider = new GoogleAuthProvider();
