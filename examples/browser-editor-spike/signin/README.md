# Spike: sign in with GitHub, in Blood

Not for merging. A Cloudflare Worker written in Blood with blood-web, which trades GitHub's code for a token.
It keeps nothing and never sees a site. Tried in Cloudflare's own runtime on this computer, with a stand-in for GitHub.

```sh
# Blood 0.0.30
blood build signin.bw_worker_call -o signin.wasm --emit cdylib --target wasm32-unknown-unknown --opt z --lto full
cp PATH/TO/blood-web/js/blood-worker.min.js .     # of the commit in package.blood
npm install --no-save miniflare@4 && node check.mjs
```
