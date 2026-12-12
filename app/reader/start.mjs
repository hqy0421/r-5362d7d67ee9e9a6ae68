import { parseProofRoute } from '../plan/routes.mjs';
import { startArtwork } from './artwork.mjs';
import { installFrontMatter, receiveBody } from './content.mjs';
import { observeResources, observeViewport, signalProof } from './evidence.mjs';

const proof = parseProofRoute(location);
if (proof) {
  observeResources();
  installFrontMatter(proof);
  const emitPosition = observeViewport();
  signalProof('boot', { folio: proof.page.folio, revision: proof.edition.id });
  receiveBody(proof, emitPosition);
  startArtwork(proof);
}
