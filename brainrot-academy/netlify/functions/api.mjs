// Netlify Function: accounts + cloud save, stored in Netlify Blobs. No external services.
import { getStore } from '@netlify/blobs';
import { handle } from './lib.mjs';

export default async req => handle(req, getStore({ name: 'brainrot-academy', consistency: 'strong' }));
export const config = { path: '/api/*' };
