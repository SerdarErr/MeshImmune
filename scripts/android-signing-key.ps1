# Creates the Android upload key and stores it as GitHub Actions secrets, so the
# Android workflow signs release builds that Google Play accepts.
# Run it yourself, once:  powershell -ExecutionPolicy Bypass -File scripts/android-signing-key.ps1
# Needs: Java (keytool) and the GitHub CLI signed in (gh auth login).
param([string]$Repo = 'SerdarErr/MeshImmune', [string]$Alias = 'upload')
$ErrorActionPreference = 'Stop'

$keystore = Join-Path $env:USERPROFILE 'meshimmune-upload.jks'
if (Test-Path $keystore) { throw "$keystore already exists. Reuse it instead of making a new key." }
if (Test-Path 'C:\Tools\gh\bin\gh.exe') { $env:Path = "C:\Tools\gh\bin;$env:Path" }

$secure = Read-Host 'Choose a password for the key (at least 8 characters)' -AsSecureString
$password = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
if ($password.Length -lt 8) { throw 'The password is too short.' }

keytool -genkeypair -v -storetype PKCS12 -keystore $keystore -alias $Alias -keyalg RSA -keysize 4096 -validity 10000 `
  -storepass $password -keypass $password -dname 'CN=MeshImmune, O=MeshImmune'
if ($LASTEXITCODE -ne 0) { throw 'keytool failed.' }

[Convert]::ToBase64String([IO.File]::ReadAllBytes($keystore)) | gh secret set ANDROID_KEYSTORE_BASE64 -R $Repo
$password | gh secret set ANDROID_KEYSTORE_PASSWORD -R $Repo
$password | gh secret set ANDROID_KEY_PASSWORD -R $Repo
$Alias    | gh secret set ANDROID_KEY_ALIAS -R $Repo

Write-Host ''
Write-Host "Key saved to $keystore and added to GitHub secrets."
Write-Host 'Back up this file and the password somewhere safe (a password manager). Do not commit it.'
