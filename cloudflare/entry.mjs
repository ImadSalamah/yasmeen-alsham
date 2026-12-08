import {createRemoteJWKSet, jwtVerify} from 'jose';
import nursery from '../dist/server/index.js';

const keysets = new Map();
export default {
  async fetch(request, env, context) {
    const issuer = env.ACCESS_ISSUER;
    if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) || !env.ACCESS_AUD) {
      return new Response('إعداد دخول الموظفين غير مكتمل', {status:503});
    }
    const token = request.headers.get('Cf-Access-Jwt-Assertion');
    if (!token) return new Response('الدخول مطلوب', {status:401});
    let email;
    try {
      if (!keysets.has(issuer)) keysets.set(issuer,createRemoteJWKSet(new URL('/cdn-cgi/access/certs',issuer)));
      const {payload} = await jwtVerify(token,keysets.get(issuer),{
        issuer,audience:env.ACCESS_AUD,algorithms:['RS256'],requiredClaims:['exp','sub','email']
      });
      if (typeof payload.email !== 'string') throw Error();
      email = payload.email.toLowerCase();
    } catch {
      return new Response('تعذّر التحقق من تسجيل الدخول', {status:401});
    }
    const profile = await env.DB.prepare('SELECT p.id FROM staff_emails e JOIN profiles p ON p.id=e.profile_id WHERE e.email=? AND p.active=1').bind(email).first();
    if (!profile) return new Response('هذا الحساب غير مفعّل للمشتل', {status:403});
    const headers = new Headers(request.headers);
    headers.delete('oai-authenticated-user-email');
    headers.set('oai-authenticated-user-id',profile.id);
    const path=new URL(request.url).pathname;
    if(path==='/signout-with-chatgpt') return Response.redirect(new URL('/cdn-cgi/access/logout',request.url),302);
    if(path==='/signin-with-chatgpt') return Response.redirect(new URL('/admin/',request.url),302);
    return nursery.fetch(new Request(request,{headers}),env,context);
  }
};
