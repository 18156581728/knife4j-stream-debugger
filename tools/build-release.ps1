[CmdletBinding()]
param(
    [string]$Version = "4.4.0-stream.3",
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$NodeHome = $env:NODE_HOME,
    [string]$MavenCommand = "",
    [string]$RepositoryUrl = "",
    [int]$AppSmokePort = 18080,
    [int]$SmokePort = 18081,
    [switch]$Deploy
)

$ErrorActionPreference = "Stop"

function Resolve-JavaHome([string]$candidate) {
    if ($candidate -and (Test-Path -LiteralPath (Join-Path $candidate "bin\java.exe"))) {
        return (Resolve-Path -LiteralPath $candidate).Path
    }
    $jdkRoot = Join-Path $env:USERPROFILE ".jdks"
    if (Test-Path -LiteralPath $jdkRoot) {
        $jdk = Get-ChildItem -LiteralPath $jdkRoot -Directory |
            Where-Object { $_.Name -match "^(ms|corretto|temurin)-?21" } |
            Sort-Object LastWriteTime -Descending |
            Select-Object -First 1
        if ($jdk) {
            return $jdk.FullName
        }
    }
    throw "JDK 21 was not found. Pass -JavaHome explicitly."
}

function Resolve-NodeHome([string]$candidate) {
    $paths = @()
    if ($candidate) {
        $paths += $candidate
    }
    $paths += (Join-Path $env:USERPROFILE "AppData\Local\Volta\tools\image\node\22.12.0")
    $paths += (Join-Path $env:TEMP "node-v22.12.0-win-x64")
    $paths += (Join-Path $env:TEMP "node-v16.20.2-win-x64")
    $paths += "C:\Program Files\nodejs"
    foreach ($path in $paths) {
        $node = Join-Path $path "node.exe"
        if (Test-Path -LiteralPath $node) {
            $version = (& $node -v).Trim()
            if ($version -match "^v(20|22|24)\.") {
                return (Resolve-Path -LiteralPath $path).Path
            }
        }
    }
    throw "Node 20+ was not found. Node 22.12.0 is recommended. Pass -NodeHome explicitly."
}

function Resolve-MavenCommand([string]$candidate) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
        return (Resolve-Path -LiteralPath $candidate).Path
    }
    $command = Get-Command mvn.cmd -ErrorAction SilentlyContinue
    if ($command) {
        return $command.Source
    }
    $wrapperRoot = Join-Path $env:USERPROFILE ".m2\wrapper\dists"
    if (Test-Path -LiteralPath $wrapperRoot) {
        $maven = Get-ChildItem -LiteralPath $wrapperRoot -Recurse -Filter mvn.cmd |
            Where-Object { $_.FullName -match "apache-maven-3\.9\." } |
            Sort-Object FullName -Descending |
            Select-Object -First 1
        if ($maven) {
            return $maven.FullName
        }
    }
    throw "Maven 3.9.x was not found. Pass -MavenCommand explicitly."
}

function Invoke-Checked {
    param(
        [string]$File,
        [string[]]$Arguments,
        [string]$WorkingDirectory
    )
    Push-Location -LiteralPath $WorkingDirectory
    $previousErrorAction = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $File @Arguments 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Command failed with exit code $LASTEXITCODE`: $File $($Arguments -join ' ')"
        }
    }
    finally {
        $ErrorActionPreference = $previousErrorAction
        Pop-Location
    }
}

function Get-NativeText {
    param(
        [string]$File,
        [string[]]$Arguments
    )
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo.FileName = $File
    $process.StartInfo.Arguments = ($Arguments | ForEach-Object { '"' + $_ + '"' }) -join " "
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true
    $process.Start() | Out-Null
    $standardOutput = $process.StandardOutput.ReadToEnd()
    $standardError = $process.StandardError.ReadToEnd()
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) {
        throw "Command failed with exit code $($process.ExitCode): $File $($Arguments -join ' ')"
    }
    return ($standardOutput + $standardError)
}

function Wait-ForUrl {
    param(
        [string]$Url,
        [int]$TimeoutSeconds = 30
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -eq 200) {
                return $response
            }
        }
        catch {
            Start-Sleep -Milliseconds 500
        }
    }
    throw "Timed out waiting for $Url"
}

if ($Version -notmatch "^4\.4\.0-stream\.\d+$") {
    throw "Version must match 4.4.0-stream.N: $Version"
}

$repositoryRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$vendorRoot = Join-Path $repositoryRoot "vendor\knife4j-4.4.0"
$vueRoot = Join-Path $vendorRoot "knife4j-vue-next"
$knifeRoot = Join-Path $vendorRoot "knife4j"
$consumerRoot = Join-Path $repositoryRoot "samples\consumer-app"
$releaseRoot = Join-Path $repositoryRoot "release\$Version"
$expectedCommit = (Get-Content -Raw -LiteralPath (Join-Path $vendorRoot "UPSTREAM_COMMIT")).Trim()

$JavaHome = Resolve-JavaHome $JavaHome
$NodeHome = Resolve-NodeHome $NodeHome
$MavenCommand = Resolve-MavenCommand $MavenCommand
$node = Join-Path $NodeHome "node.exe"
$npm = Join-Path $NodeHome "npm.cmd"
$java = Join-Path $JavaHome "bin\java.exe"
$jar = Join-Path $JavaHome "bin\jar.exe"
$env:JAVA_HOME = $JavaHome
$env:Path = "$NodeHome;$JavaHome\bin;$env:Path"

function Resolve-DistributionCommit([string]$path) {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        return "unknown"
    }
    $commit = (& git -C $path rev-parse HEAD 2>$null)
    if ($LASTEXITCODE -ne 0 -or -not $commit) {
        return "unknown"
    }
    $dirty = (& git -C $path status --porcelain 2>$null)
    $suffix = if ($dirty) { "-dirty" } else { "" }
    return $commit.Trim() + $suffix
}

$distributionCommit = Resolve-DistributionCommit $repositoryRoot

$javaVersion = Get-NativeText $java @("-version")
if ($javaVersion -notmatch 'version "21') {
    throw "A JDK 21 runtime is required.`n$javaVersion"
}
$nodeVersion = (& $node -v).Trim()
$npmVersion = (& $npm -v).Trim()
$mavenVersion = Get-NativeText $MavenCommand @("-version")
Write-Host "Java: $javaVersion"
Write-Host "Node: $nodeVersion / npm $npmVersion"
Write-Host "Maven: $mavenVersion"
Write-Host "Upstream commit: $expectedCommit"
Write-Host "Distribution commit: $distributionCommit"

Invoke-Checked $npm @("ci", "--no-audit", "--no-fund") $vueRoot
Invoke-Checked $npm @("run", "typecheck") $vueRoot
Invoke-Checked $npm @("run", "test") $vueRoot
Invoke-Checked $npm @("run", "build:webjar") $vueRoot

$mavenArgs = @(
    "clean",
    $(if ($Deploy) { "deploy" } else { "install" }),
    "-pl",
    "knife4j-core,knife4j-openapi3-ui,knife4j-openapi3-jakarta-spring-boot-starter",
    "-am",
    "-DskipTests",
    "-Dbuild.commit=$distributionCommit"
)
if ($Deploy) {
    if (-not $RepositoryUrl) {
        throw "-RepositoryUrl is required with -Deploy"
    }
    $mavenArgs += "-DaltDeploymentRepository=internal::default::$RepositoryUrl"
}
Invoke-Checked $MavenCommand $mavenArgs $knifeRoot

$coreJar = Join-Path $knifeRoot "knife4j-core\target\knife4j-core-$Version.jar"
$uiJar = Join-Path $knifeRoot "knife4j-openapi3-ui\target\knife4j-openapi3-ui-$Version.jar"
$starterJar = Join-Path $knifeRoot "knife4j-openapi3-jakarta-spring-boot-starter\target\knife4j-openapi3-jakarta-spring-boot-starter-$Version.jar"
foreach ($artifact in @($coreJar, $uiJar, $starterJar)) {
    if (-not (Test-Path -LiteralPath $artifact)) {
        throw "Missing release artifact: $artifact"
    }
}

$uiEntries = ((& $jar tf $uiJar) -join "`n")
if ($uiEntries -notmatch "META-INF/resources/doc.html") {
    throw "The UI JAR does not contain doc.html"
}
if ($uiEntries -notmatch "META-INF/knife4j-stream-build.properties") {
    throw "The UI JAR does not contain build metadata"
}
$starterEntries = ((& $jar tf $starterJar) -join "`n")
if ($starterEntries -notmatch "META-INF/knife4j-stream-build.properties") {
    throw "The starter JAR does not contain build metadata"
}

Invoke-Checked $MavenCommand @("clean", "test", "package") $repositoryRoot

$appJar = Get-ChildItem -LiteralPath (Join-Path $repositoryRoot "target") -Filter "*.jar" |
    Where-Object { $_.Name -notlike "*.original" } |
    Select-Object -First 1
if (-not $appJar) {
    throw "Verification application JAR was not generated"
}
$appOut = Join-Path $env:TEMP "knife4j-app-$PID.out.log"
$appErr = Join-Path $env:TEMP "knife4j-app-$PID.err.log"
$appProcess = Start-Process -FilePath $java `
    -ArgumentList @("-jar", $appJar.FullName, "--server.port=$AppSmokePort") `
    -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $appOut -RedirectStandardError $appErr
try {
    Wait-ForUrl "http://localhost:$AppSmokePort/v3/api-docs" | Out-Null
    Invoke-Checked $npm @("run", "test:e2e", "--", "http://localhost:$AppSmokePort") $vueRoot
}
finally {
    if ($appProcess -and -not $appProcess.HasExited) {
        Stop-Process -Id $appProcess.Id -Force
        $appProcess.WaitForExit()
    }
}

Invoke-Checked $MavenCommand @("clean", "test", "package") $consumerRoot

Push-Location -LiteralPath $consumerRoot
try {
    $dependencyTree = (& $MavenCommand dependency:tree 2>&1 | Out-String)
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to generate the consumer dependency tree"
    }
}
finally {
    Pop-Location
}
if ($dependencyTree -match "com\.github\.xiaoymin:knife4j") {
    throw "Official Knife4j artifacts were found in the consumer dependency tree"
}
if ($dependencyTree -notmatch "com\.ji\.knife4j:knife4j-openapi3-ui:jar:$([regex]::Escape($Version))") {
    throw "The custom UI artifact is missing from the consumer dependency tree"
}

$consumerJar = Get-ChildItem -LiteralPath (Join-Path $consumerRoot "target") -Filter "*.jar" |
    Where-Object { $_.Name -notlike "*.original" } |
    Select-Object -First 1
if (-not $consumerJar) {
    throw "Consumer executable JAR was not generated"
}

$smokeOut = Join-Path $env:TEMP "knife4j-consumer-$PID.out.log"
$smokeErr = Join-Path $env:TEMP "knife4j-consumer-$PID.err.log"
$consumerProcess = Start-Process -FilePath $java `
    -ArgumentList @("-jar", $consumerJar.FullName, "--server.port=$SmokePort") `
    -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $smokeOut -RedirectStandardError $smokeErr
try {
    $doc = Wait-ForUrl "http://localhost:$SmokePort/doc.html"
    $api = Wait-ForUrl "http://localhost:$SmokePort/v3/api-docs"
    $sse = Invoke-WebRequest -Uri "http://localhost:$SmokePort/demo/sse" -UseBasicParsing -TimeoutSec 10
    if ($doc.Content -notmatch "webjars/") {
        throw "Consumer doc.html was not served by the custom UI"
    }
    if ($api.Content -notmatch "/demo/sse" -or $api.Content -notmatch "text/event-stream") {
        throw "Consumer OpenAPI does not contain the expected stream metadata"
    }
    if ($sse.Content -notmatch "consumer-sse-1") {
        throw "Consumer SSE stream did not return the expected event"
    }
}
finally {
    if ($consumerProcess -and -not $consumerProcess.HasExited) {
        Stop-Process -Id $consumerProcess.Id -Force
        $consumerProcess.WaitForExit()
    }
}

New-Item -ItemType Directory -Force -Path $releaseRoot | Out-Null
$artifacts = @($coreJar, $uiJar, $starterJar)
foreach ($artifact in $artifacts) {
    Copy-Item -LiteralPath $artifact -Destination $releaseRoot -Force
}
Copy-Item -LiteralPath (Join-Path $knifeRoot "knife4j-core\.flattened-pom.xml") `
    -Destination (Join-Path $releaseRoot "knife4j-core-$Version.pom") -Force
Copy-Item -LiteralPath (Join-Path $knifeRoot "knife4j-openapi3-ui\.flattened-pom.xml") `
    -Destination (Join-Path $releaseRoot "knife4j-openapi3-ui-$Version.pom") -Force
Copy-Item -LiteralPath (Join-Path $knifeRoot "knife4j-openapi3-jakarta-spring-boot-starter\.flattened-pom.xml") `
    -Destination (Join-Path $releaseRoot "knife4j-openapi3-jakarta-spring-boot-starter-$Version.pom") -Force

$treePath = Join-Path $releaseRoot "consumer-dependency-tree.txt"
$dependencyTree | Set-Content -LiteralPath $treePath -Encoding UTF8
$buildInfo = @"
# Knife4j Stream $Version

- Upstream version: 4.4.0
- Upstream commit: $expectedCommit
- Distribution commit: $distributionCommit
- Built at: $((Get-Date).ToString("o"))
- Java: $(($javaVersion -split "\r?\n")[0].Trim())
- Node: $nodeVersion
- npm: $npmVersion
- Features: sse, flux, ndjson, json-seq, text-stream, x-knife4j-stream, vue3-workbench, markdown-examples, split-pane, font-scale, persisted-request-drafts, load-openapi-examples
- Browser E2E: passed
- Consumer smoke: passed
"@
$buildInfo | Set-Content -LiteralPath (Join-Path $releaseRoot "BUILD-INFO.md") -Encoding UTF8

Get-ChildItem -LiteralPath $releaseRoot -File |
    Where-Object { $_.Extension -in @(".jar", ".pom") } |
    ForEach-Object {
        $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $($_.Name)" | Set-Content -LiteralPath "$($_.FullName).sha256" -Encoding ASCII
    }

Write-Host "Release created: $releaseRoot"
