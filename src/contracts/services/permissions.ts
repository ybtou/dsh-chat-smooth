/** The permission catalog (`permissionPresets` namespace): the options and the default. */
export interface HostPermissionCatalogAnswer {
  ok?: boolean
  value?: { options?: HostPermissionOption[], defaultPreset?: string }
}

/** One permission preset the host serves, including a third-party plugin's. */
export interface HostPermissionOption {
  value: string
  name?: string
  description?: string
}