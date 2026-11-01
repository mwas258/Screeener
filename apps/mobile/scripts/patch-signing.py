"""Make the generated Android project sign release builds with our own key (read from environment variables)."""
import sys

path = sys.argv[1]
s = open(path).read()
signing = """    signingConfigs {
        release {
            storeFile file('release.keystore')
            storePassword System.getenv('KS_PASS')
            keyAlias System.getenv('KS_ALIAS')
            keyPassword System.getenv('KS_PASS')
        }
"""
assert 'signingConfigs {' in s, 'no signingConfigs block found'
s = s.replace('    signingConfigs {\n', signing, 1)
i = s.index('buildTypes {')
j = s.index('release {', i)
old = 'signingConfig signingConfigs.debug'
k = s.index(old, j)
s = s[:k] + 'signingConfig signingConfigs.release' + s[k + len(old):]
open(path, 'w').write(s)
print('release signing configured')
