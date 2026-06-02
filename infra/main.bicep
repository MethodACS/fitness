@description('Azure region for all resources')
param location string = 'southeastasia'

@description('Base name used for resource naming')
param appBaseName string = 'fittrack'

var uniqueSuffix = uniqueString(resourceGroup().id)
var planName = '${appBaseName}-plan-${uniqueSuffix}'
var webAppName = '${appBaseName}-${uniqueSuffix}'

// ── App Service Plan (Linux B1) ───────────────────────────────────────────────
resource appServicePlan 'Microsoft.Web/serverfarms@2023-01-01' = {
  name: planName
  location: location
  kind: 'linux'
  sku: {
    name: 'B1'
    tier: 'Basic'
    capacity: 1
  }
  properties: {
    reserved: true   // Required for Linux
  }
}

// ── Web App ───────────────────────────────────────────────────────────────────
resource webApp 'Microsoft.Web/sites@2023-01-01' = {
  name: webAppName
  location: location
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|20-lts'
      appCommandLine: 'node server.js'
      alwaysOn: true
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      http20Enabled: true
      appSettings: [
        {
          name: 'NODE_ENV'
          value: 'production'
        }
        {
          name: 'DB_PATH'
          value: '/home/data/fitness.db'
        }
        {
          name: 'SCM_DO_BUILD_DURING_DEPLOYMENT'
          value: 'true'
        }
        {
          name: 'WEBSITE_NODE_DEFAULT_VERSION'
          value: '~20'
        }
      ]
    }
  }
}

// ── Outputs ───────────────────────────────────────────────────────────────────
output webAppName string = webApp.name
output webAppUrl  string = 'https://${webApp.properties.defaultHostName}'
