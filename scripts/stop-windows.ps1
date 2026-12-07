# Stop and remove the Prelegal container (Windows).
# `docker rm -f` succeeds even when the container is missing, so check first.
if (docker ps -aq --filter "name=^prelegal$") {
    docker rm -f prelegal | Out-Null
    Write-Host "Prelegal stopped."
} else {
    Write-Host "Prelegal was not running."
}
