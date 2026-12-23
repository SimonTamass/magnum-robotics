// Offline wire-contract simulator. It cannot run for a real deployment, access a registry,
// start a server or change provider state. Values in its response are test fixtures.
import {origin, positiveId, previewUrl, requireThat, revision} from './policy.mjs'
import {imageReference} from './service.mjs'

try {
  let input = ''
  for await (const chunk of process.stdin) {
    input += chunk
    requireThat(input.length <= 8192, 'Input too large')
  }
  const {repository, run, action, sha, url, image, digest, artifact, pr} = JSON.parse(input)
  requireThat(repository === 'example/magnum-website-dev' && positiveId(run) && revision(sha), 'Fixture only')
  let result
  if (action === 'preview') {
    requireThat(url === previewUrl(sha, 'preview.example.invalid') && positiveId(artifact) &&
      positiveId(pr) && /^[a-f0-9]{64}$/.test(digest), 'Invalid preview fixture')
    result = {url, sha, digest}
  } else {
    requireThat(['deploy', 'rollback', 'withdraw'].includes(action) && origin(url) === 'https://site.example.invalid'
      && imageReference(image).startsWith('registry.example.invalid/robotics@sha256:'), 'Invalid release fixture')
    result = {sha, image, ...(action === 'withdraw' ? {inactive: true} : {originTls: true})}
  }
  process.stdout.write(JSON.stringify({demo: true, ...result}))
} catch {
  process.stderr.write('Invalid offline fixture\n')
  process.exitCode = 1
}
