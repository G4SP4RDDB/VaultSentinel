import type { APIRoute } from 'astro';
import { LOGO_FILES } from '../../lib/logos.ts';

export const getStaticPaths = () => Object.keys(LOGO_FILES).map((name) => ({ params: { name } }));
export const GET: APIRoute = ({ params }) => new Response(LOGO_FILES[params['name']!], { headers: { 'content-type': 'image/svg+xml' } });
