import { initializeApp } from 'firebase/app';
import {
    getFirestore, collection, doc, onSnapshot,
    query, where, orderBy, getDocs
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { firebaseConfig } from './config.js';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const storage = getStorage(app);

// Re-export Firestore helpers so other modules only need to import from here
export { collection, doc, onSnapshot, query, where, orderBy, getDocs };
