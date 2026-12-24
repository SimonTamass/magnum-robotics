import {check} from './accounts.mjs';

// Server-only integration point. The future MCP adapter must use its authenticated
// principal and the exact commit it just created, never claims from a tool call.
// The attribution grants no permission to approve, deploy or restore a release.
export function bindDeploymentActor(db, authenticatedUserId, sha) {
  check(Number.isSafeInteger(authenticatedUserId) && authenticatedUserId > 0);
  check(typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha), 'Versiune nevalidă.', 422);
  const result = db.prepare(`INSERT INTO deployment_attributions (sha,actorId,actor,stamp)
    SELECT ?, id, name, ? FROM users WHERE id=? AND active=1
      AND NOT EXISTS (SELECT 1 FROM revisions WHERE kind='deployment' AND json_extract(after,'$.sha')=?)
    ON CONFLICT(sha) DO NOTHING`).run(sha,Date.now(),authenticatedUserId,sha);
  check(result.changes===1,'Versiunea nu poate fi asociată acestui cont.',409);
}
