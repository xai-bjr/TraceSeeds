[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$RootPath,
    [long]$SinceRecordId = 0,
    [int]$MaxEvents = 1000,
    [switch]$InitializeCursor
)
$ErrorActionPreference = "Stop"
$resolvedRoot = [System.IO.Path]::GetFullPath($RootPath).TrimEnd('\', '/')
$comparisonRoot = $resolvedRoot + [System.IO.Path]::DirectorySeparatorChar
$lastRecordId = $SinceRecordId
$results = @()
function Get-EventField {
    param([xml]$Xml, [string]$Name)
    $node = $Xml.Event.EventData.Data | Where-Object { $_.GetAttribute("Name") -eq $Name } | Select-Object -First 1
    if ($null -eq $node) { return $null }
    return [string]$node.InnerText
}
try {
    if ($InitializeCursor) {
        $latest = Get-WinEvent -LogName Security -MaxEvents 1 -ErrorAction Stop
        $lastRecordId = [long]$latest.RecordId
    }
    else {
        if ($MaxEvents -lt 1 -or $MaxEvents -gt 10000) { throw "MaxEvents must be between 1 and 10000." }
        $xpath = "*[System[(EventID=4663) and (EventRecordID > $SinceRecordId)]]"
        try {
            $items = @(Get-WinEvent -LogName Security -FilterXPath $xpath -Oldest -MaxEvents $MaxEvents -ErrorAction Stop)
        }
        catch {
            if ($_.Exception.Message -match "No events were found") { $items = @() }
            else { throw }
        }
        foreach ($item in $items) {
            if ([long]$item.RecordId -gt $lastRecordId) { $lastRecordId = [long]$item.RecordId }
            [xml]$xml = $item.ToXml()
            $objectName = Get-EventField -Xml $xml -Name "ObjectName"
            if ([string]::IsNullOrWhiteSpace($objectName)) { continue }
            try { $fullObjectPath = [System.IO.Path]::GetFullPath($objectName) }
            catch { continue }
            $isUnderRoot = $fullObjectPath.Equals($resolvedRoot, [System.StringComparison]::OrdinalIgnoreCase) -or $fullObjectPath.StartsWith($comparisonRoot, [System.StringComparison]::OrdinalIgnoreCase)
            if (-not $isUnderRoot) { continue }
            if ($fullObjectPath.Equals($resolvedRoot, [System.StringComparison]::OrdinalIgnoreCase)) { $relativePath = "." }
            else { $relativePath = $fullObjectPath.Substring($comparisonRoot.Length).Replace('\', '/') }
            $created = $item.TimeCreated
            $results += [pscustomobject]@{
                eventId = [int]$item.Id
                recordId = [long]$item.RecordId
                eventTime = if ($created) { $created.ToUniversalTime().ToString("o") } else { $null }
                computer = [string]$item.MachineName
                relativePath = $relativePath
                subjectSid = Get-EventField -Xml $xml -Name "SubjectUserSid"
                subjectUserName = Get-EventField -Xml $xml -Name "SubjectUserName"
                subjectDomainName = Get-EventField -Xml $xml -Name "SubjectDomainName"
                subjectLogonId = Get-EventField -Xml $xml -Name "SubjectLogonId"
                objectType = Get-EventField -Xml $xml -Name "ObjectType"
                processIdHex = Get-EventField -Xml $xml -Name "ProcessId"
                processName = Get-EventField -Xml $xml -Name "ProcessName"
                handleId = Get-EventField -Xml $xml -Name "HandleId"
                accesses = Get-EventField -Xml $xml -Name "AccessList"
                accessMask = Get-EventField -Xml $xml -Name "AccessMask"
            }
        }
    }
    [pscustomobject]@{ lastRecordId = $lastRecordId; events = @($results) } | ConvertTo-Json -Depth 6 -Compress
}
catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 3
}
