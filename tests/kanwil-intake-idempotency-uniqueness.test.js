'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const start=source.indexOf('function kanwilFindUniqueIdempotencyRowV1_(rows,keyIndex,key){');
const end=source.indexOf('\nfunction kanwilBuildExistingIdempotencyIndexV1_(',start);
assert(start>=0&&end>start,'Unique idempotency row helper exists');
const helper=source.slice(start,end);
const find=new Function(helper+'\nreturn kanwilFindUniqueIdempotencyRowV1_;')();
const rows=[{idempotency_key:'request-123',payload_sha256:'hash-a'},
 {idempotency_key:'request-456',payload_sha256:'hash-b'}];
assert.equal(find(rows,'idempotency_key','request-123'),rows[0],
 'Returns the sole persisted row for a retry');
assert.equal(find(rows,'idempotency_key','request-missing'),null,
 'Returns null for a new request');
assert.throws(()=>find([...rows,{idempotency_key:'request-123',payload_sha256:'hash-a'}],
 'idempotency_key','request-123'),/KANWIL_STAGING_IDEMPOTENCY_KEY_DUPLICATE/,
 'Fails closed if persisted identity is duplicated even when payloads match');
assert.throws(()=>find([...rows,{idempotency_key:'request-123',payload_sha256:'different'}],
 'idempotency_key','request-123'),/KANWIL_STAGING_IDEMPOTENCY_KEY_DUPLICATE/,
 'Fails closed if duplicate identity has conflicting payloads');
const intakeStart=source.indexOf('function saveKanwilApplication(payload){');
const intakeEnd=source.indexOf('\nfunction saveKanwilImportBatch(payload){',intakeStart);
const intake=source.slice(intakeStart,intakeEnd);
assert(intake.includes('kanwilFindUniqueIdempotencyRowV1_(values.slice(1),h.idempotency_key,submissionId)'),
 'Manual intake resolves retries through unique identity lookup');
assert(!intake.includes('.find(r=>String(r[h.idempotency_key]'),
 'Manual intake does not silently select the first duplicate identity');
console.log('Kanwil intake idempotency uniqueness contract passed.');
