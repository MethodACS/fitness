targetScope = 'resourceGroup'

@minLength(1)
@maxLength(64)
param environmentName string

@minLength(1)
param location string

param sessionId string
param deployedBy string
param createdAt string
param deployerObjectId string

@secure()
param basicAuthPassword string

var tags = {
  'app-onboard-skill': 'true'
  'app-onboard-session-id': sessionId
  'created-at': createdAt
  environment: environmentName
  'deployed-by': deployedBy
}

var appServicePlanName = 'asp-fitness-tracker-dev-a345'
var appServiceName = 'app-fitness-tracker-dev-a345'
var linuxFxVersion = 'NODE|20-lts'
var appSettings = [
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
    name: 'ENABLE_ORYX_BUILD'
    value: 'true'
  }
  {
    name: 'ORYX_DISABLE_COMPRESSION'
    value: 'true'
  }
  {
    name: 'WEBSITES_CONTAINER_START_TIME_LIMIT'
    value: '1800'
  }
  {
    name: 'WEBSITE_NODE_DEFAULT_VERSION'
    value: '~20'
  }
  {
    name: 'BASIC_AUTH_USERNAME'
    value: 'fit'
  }
  {
    name: 'BASIC_AUTH_PASSWORD'
    value: basicAuthPassword
  }
]

module appServiceModule './modules/app-service.bicep' = {
  name: 'app-service'
  params: {
    location: location
    tags: tags
    appServicePlanName: appServicePlanName
    appServiceName: appServiceName
    linuxFxVersion: linuxFxVersion
    appSettings: appSettings
  }
}

output appServicePlanId string = appServiceModule.outputs.appServicePlanId
output appServiceName string = appServiceModule.outputs.appServiceName
output appServiceUrl string = appServiceModule.outputs.appServiceUrl
output deployerObjectId string = deployerObjectId
