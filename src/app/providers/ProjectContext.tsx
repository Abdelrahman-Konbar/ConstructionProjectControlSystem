import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

interface ProjectContextValue { selectedProjectId?: string }
const ProjectContext = createContext<ProjectContextValue>({})

export function ProjectProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const routeProjectId = pathname.match(/^\/projects\/([^/]+)/)?.[1]
  const [lastProjectId, setLastProjectId] = useState<string>()
  useEffect(() => {
    if (routeProjectId) setLastProjectId(routeProjectId)
    else if (pathname === '/projects' || pathname === '/login') setLastProjectId(undefined)
  }, [pathname, routeProjectId])
  const selectedProjectId = routeProjectId ?? (pathname === '/projects' || pathname === '/login' ? undefined : lastProjectId)
  const value = useMemo(() => ({ selectedProjectId }), [selectedProjectId])
  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>
}

export function useProjectContext() { return useContext(ProjectContext) }
