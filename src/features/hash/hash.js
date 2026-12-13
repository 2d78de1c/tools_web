import { md5, sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { encodeUtf8 } from '../../shared/utf8.js'

const HASH_ALGORITHMS = { md5, sha1, sha256, sha384, sha512 }

export function calculateHash(algorithm, input) {
  if (!Object.hasOwn(HASH_ALGORITHMS, algorithm)) throw new Error('未知哈希算法')
  return bytesToHex(HASH_ALGORITHMS[algorithm](encodeUtf8(input)))
}
