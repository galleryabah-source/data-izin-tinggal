'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const code=fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8');
const targets=[...html.matchAll(/class="nav-item[^"]*"[^>]*data-target="([^"]+)"/g)].map(m=>m[1]);
const unique=[...new Set(targets)];
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert(unique.length>=10,'expected full back-office navigation inventory');
for(const target of unique)assert(ids.includes(target),'navigation target must exist: '+target);
for(const target of ['dashboard','mapSection','drilldownSection','analytics','annualAnalyticsSection','mpasporQuotaSection','adminSection','dailyInputSection','registrySection','tvContentSection','governanceSection','healthSection','backupRecoverySection','auditSection'])assert(unique.includes(target),'expected menu route: '+target);
const routeStart=html.indexOf('function setBackOfficePage(');
const routeEnd=html.indexOf('\nfunction toggleMobileNav',routeStart);
assert(routeStart>=0&&routeEnd>routeStart,'route function exists');
const route=html.slice(routeStart,routeEnd);
assert(route.includes("if(!main)return false;"),'missing workspace returns explicit failure');
assert(route.includes('while(node&&node!==main)'), 'nested route ancestor reveal');
assert(route.includes("return true;"),'route reports explicit success');
const navigateStart=html.indexOf('function navigateTo(');
const navigateEnd=html.indexOf('\nfunction initSidebarNavigation',navigateStart);
const navigate=html.slice(navigateStart,navigateEnd);
assert(navigate.includes("if(shown===false)throw new Error('NAVIGATION_TARGET_NOT_REVEALED:'"),'navigation surfaces failed route activation');
assert(navigate.includes("history.replaceState"),'route hash is maintained where supported');
assert(html.includes("window.top.location.href=WEB_APP_URL+'?view=tv'"),'INTAL TV menu opens the deployed TV route');
assert(html.includes("window.top.location.href=WEB_APP_URL+'?view=tv-mobile'"),'mobile TV menu opens the deployed TV route');
const doGetStart=code.indexOf('function doGet(e){');
const doGetEnd=code.indexOf('\nfunction setupApp_()',doGetStart);
assert(doGetStart>=0&&doGetEnd>doGetStart,'web entrypoint exists');
const doGet=code.slice(doGetStart,doGetEnd);
assert(!doGet.includes('requireBackOfficeAccess_'),'HtmlService shell must render before personal Gmail authentication');
assert(!doGet.includes('getCurrentUser_'),'entrypoint must not depend on Session.getActiveUser identity');
assert(doGet.includes('template.evaluate()'),'entrypoint renders the UI shell');
assert(doGet.includes('setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)'),'HtmlService response uses restrictive default frame policy');
assert(!doGet.includes('XFrameOptionsMode.ALLOWALL'),'HtmlService response cannot be framed by arbitrary external origins');
assert(html.includes('function getGatewaySessionV1()'),'browser Identity Gateway session reader exists');
assert(html.includes('function setGatewaySessionV1(sessionToken)'),'browser Identity Gateway session writer exists');
assert(html.includes('function clearGatewaySessionV1()'),'browser Identity Gateway logout cleanup exists');
assert(html.includes('identityGatewayDispatchRpcV1(token,fn,args)'),'browser RPC bridge forwards calls through the static dispatcher when a session is present');
assert(html.includes('if(token)return callGatewayV1(fn,...args)'),'authenticated browser calls prefer the Gateway bridge');
assert(html.includes('const INTAL_GATEWAY_PUBLIC_RPC_V1=Object.freeze(new Set(['),'unauthenticated direct RPC is restricted to an explicit public allowlist');
assert(html.includes("return Promise.reject(new Error('GATEWAY_SESSION_REQUIRED'))"),'protected RPC calls fail closed without a Gateway session');
assert(html.includes("if(!INTAL_GATEWAY_PUBLIC_RPC_V1.has(String(fn)))return Promise.reject(new Error('GATEWAY_SESSION_REQUIRED'))"),'direct browser RPC invocation is guarded by the explicit public allowlist');
assert(html.includes("'getGoogleIdentityClientConfigV1','beginGoogleIdentitySignInV1','redeemGoogleInvitationV1'"),'only onboarding methods are directly callable before login');
assert(html.includes("'getPublicTvMpasporQuota','getPublicTvResidenceDashboard','getPublicTvPassportDashboard'"),'public read-only TV endpoints remain available without a back-office session');
assert(html.includes("?'getPublicTvPassportMap':'getPublicTvResidenceMap'"),'INTAL TV map uses public read-only TV endpoints rather than protected GIS RPCs');
assert(html.includes("?'getPublicTvPassportDashboard':'getPublicTvResidenceDashboard'"),'INTAL TV dashboard uses public read-only TV endpoints rather than protected dashboard RPCs');
const tvMapSource=html.slice(html.indexOf('async function tvRefreshMap'),html.indexOf('async function tvRefresh()',html.indexOf('async function tvRefreshMap')));
assert(!tvMapSource.includes("?'getPassportMap':'getResidencePermitMap'"),'INTAL TV does not call protected map endpoints without a back-office session');
const tvDashboardSource=html.slice(html.indexOf('async function tvRefresh()'),html.indexOf('function ',html.indexOf('async function tvRefresh()')+20));
assert(!tvDashboardSource.includes("?'getPassportDashboard':'getResidencePermitDashboard'"),'INTAL TV does not call protected dashboard endpoints without a back-office session');

assert(html.includes('https://accounts.google.com/gsi/client'),'Google Identity Services library is loaded');
assert(html.includes('google.accounts.id.initialize({client_id:config.clientId,nonce:INTAL_GATEWAY_NONCE_V1,callback:handleGatewayGoogleCredentialV1})'),'Google Sign-In binds the server-issued nonce');
assert(html.includes("call('redeemGoogleInvitationV1',invitationToken,response.credential,INTAL_GATEWAY_NONCE_V1)"),'Google credential and invitation token are redeemed together');
assert(html.includes("setGatewaySessionV1(result.session)"),'successful invitation redemption stores the opaque session');
assert(html.includes("clearGatewaySessionV1();\n  window.location.reload();"),'logout clears the tab-scoped Gateway session');
assert(html.includes("await callGatewayV1('identityGatewayLogoutV1')"),'logout revokes the session server-side before clearing browser state');
assert(html.includes("const INTAL_GATEWAY_SESSION_CHANNEL_V1='intal-gateway-session-events-v1'"),'browser tabs share a token-free session termination channel');
assert(html.includes("channel.postMessage({type:'session-ended',reason:String(reason||'ended')})"),'logout broadcasts only a session-ended event, never the session token');
assert(html.includes("event.data.type==='session-ended'"),'other active tabs clear their tab-scoped session when logout is broadcast');
assert(html.includes("SESSION_(INVALID|REVOKED|EXPIRED|IDLE_EXPIRED|USER_INACTIVE|ACTIVITY_INVALID)"),'idle-expired and invalid-activity sessions are treated as terminal');
assert(html.includes("broadcastGatewaySessionEndedV1('logout')"),'successful logout notifies other browser tabs');
assert(html.includes("if(isTerminalGatewaySessionErrorV1(e))"),'terminal session failures from any protected RPC clear browser state and notify other tabs');

assert(html.includes('id="identityInvitationAdmin"'),'ADMIN invitation management panel exists');
assert(html.includes("call('adminCreateInvitationV1',email,displayName,role)"),'ADMIN invitation panel calls the protected Gateway invitation endpoint');
assert(html.includes("dailyPermissions.includes('admin.users')"),'ADMIN invitation panel is permission-gated');
assert(html.includes('Token berlaku')&&html.includes('tidak ditampilkan di layar'),'invitation token is not exposed in the admin UI');

assert(html.includes("if(!isTerminalGatewaySessionErrorV1(message))"),'logout does not silently discard the browser token when server revocation fails');

assert(html.includes("SESSION_(INVALID|REVOKED|EXPIRED|IDLE_EXPIRED|USER_INACTIVE|ACTIVITY_INVALID)"),'expired, idle-expired, revoked and invalid-activity sessions return to the login gate');
assert(html.includes("if(TV_MODE){tvStart();}else{initSidebarNavigation();if(getGatewaySessionV1()){boot();}else{initGatewayLoginV1();}}"),'back-office app requires a Gateway session before boot while TV remains a separate route');


console.log('INTAL full navigation and pre-auth shell contract: PASS ('+unique.length+' routes)');

const routeLoaderStart=html.indexOf('function loadBackOfficeRouteDataV1_(');
const routeLoaderEnd=html.indexOf('\nfunction navigateTo(',routeLoaderStart);
assert(routeLoaderStart>=0&&routeLoaderEnd>routeLoaderStart,'central route data loader exists');
const routeLoader=html.slice(routeLoaderStart,routeLoaderEnd);
for(const [route,loader] of Object.entries({
  dashboard:'refreshDashboard',mapSection:'refreshMap',drilldownSection:'refreshDrilldown',adminSection:'setImportSourceMode',
  analytics:'refreshCrossServiceReport',annualAnalyticsSection:'refreshPassportYoy',
  mpasporQuotaSection:'refreshMpasporQuota',dailyInputSection:'refreshDailyInput',
  registrySection:'refreshRegistry',tvContentSection:'refreshRunningTexts',
  governanceSection:'runDashboardRegressionSmoke',healthSection:'refreshDatasetHealth',
  backupRecoverySection:'refreshBackupRecovery',auditSection:'refreshAudit'
})){
  assert(routeLoader.includes(route+':{permission:'),'route has explicit permission policy: '+route);
  assert(routeLoader.includes('load:'+loader),'route has deterministic loader: '+route);
}
assert(routeLoader.includes("if(!getGatewaySessionV1())return;"),'route loaders never run before Gateway authentication');
assert(html.includes("loadBackOfficeRouteDataV1_(targetId);"),'route activation invokes the centralized data loader');
assert(html.includes("[data-target=\"governanceSection\"],[data-target=\"backupRecoverySection\"]"),'audit-only menu entries are permission-gated together with audit and health');

assert(html.includes("if(getGatewaySessionV1()&&requiredPermission&&!dailyPermissions.includes(requiredPermission))"),'authenticated navigation rejects routes before revealing unauthorized page content');
assert(html.includes("if(activeRoutePermission&&!dailyPermissions.includes(activeRoutePermission))"),'direct hash/deep-link routes are re-authorized during bootstrap');
assert(html.includes("if(!['dashboard','dailyInputSection','registrySection','tvContentSection','healthSection','auditSection'].includes(activeRoute))loadBackOfficeRouteDataV1_(activeRoute);"),'authenticated deep links invoke their page-specific loader after permissions are hydrated');
assert(html.includes("adminSection:'dataset.import'"),'Import Data route requires dataset.import');
assert(html.includes("dailyPermissions.includes('dataset.import')?'':'none'"),'Import Data navigation is hidden without import permission');
