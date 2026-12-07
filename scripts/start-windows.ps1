# Build and start Prelegal in Docker at http://localhost:8000 (Windows).
# Native commands are checked with $LASTEXITCODE: Docker writes normal progress to
# stderr, which Windows PowerShell 5.1 would treat as a fatal error under "Stop".
Set-Location (Join-Path $PSScriptRoot "..")

$Image = "prelegal"
$Name = "prelegal"
$Url = "http://localhost:8000"

docker build -t $Image .
if ($LASTEXITCODE -ne 0) { Write-Host "docker build failed."; exit 1 }

# Remove any old container. It is fine if none exists.
docker rm -f $Name *> $null

# Pass secrets such as OPENROUTER_API_KEY at run time; they are never baked into the image.
$envArgs = @()
if (Test-Path ".env" -PathType Leaf) { $envArgs = @("--env-file", ".env") }
docker run -d --name $Name -p 8000:8000 @envArgs $Image | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Host "docker run failed."; exit 1 }

for ($i = 0; $i -lt 30; $i++) {
    try {
        $response = Invoke-WebRequest -UseBasicParsing "$Url/api/health"
        if ($response.StatusCode -eq 200) {
            Write-Host "Prelegal is running at $Url"
            exit 0
        }
    } catch {
        Start-Sleep -Seconds 1
    }
}

Write-Host "Prelegal did not become healthy. Recent logs:"
docker logs --tail 50 $Name
exit 1
