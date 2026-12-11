export const useLeaveGuard = (
  source: () => unknown,
  enabled: () => boolean = () => true
) => {
  const { t } = useLang()
  const confirm = useConfirmDialog()

  const serialize = (): string => {
    try {
      return JSON.stringify(source(), (_key, value) => {
        if (typeof value === 'bigint') {
          return value.toString()
        }
        if (typeof File !== 'undefined' && value instanceof File) {
          return { name: value.name, size: value.size, lastModified: value.lastModified }
        }
        return value
      }) ?? ''
    } catch {
      return ''
    }
  }

  const snapshot = ref<string>(serialize())
  let allowOnce = false

  const isDirty = computed<boolean>(() => enabled() && serialize() !== snapshot.value)

  const markClean = () => {
    snapshot.value = serialize()
    allowOnce = false
  }

  const allowLeave = () => {
    allowOnce = true
  }

  onBeforeRouteLeave(async () => {
    if (allowOnce) {
      allowOnce = false
      return true
    }
    if (!isDirty.value) {
      return true
    }
    return await confirm({
      title: t('base.leaveGuardTitle'),
      description: t('base.leaveGuardDescription')
    })
  })

  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (allowOnce || !isDirty.value) {
      return
    }
    event.preventDefault()
    event.returnValue = ''
  }

  onMounted(() => {
    window.addEventListener('beforeunload', onBeforeUnload)
  })

  onBeforeUnmount(() => {
    if (import.meta.client) {
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  })

  return {
    isDirty,
    markClean,
    allowLeave
  }
}
