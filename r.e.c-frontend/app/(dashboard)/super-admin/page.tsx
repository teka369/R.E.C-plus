"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import InstitutionPeriodsPanel from "@/components/super-admin/InstitutionPeriodsPanel";
import ThemeToggle from "@/components/ui/ThemeToggle";
import api from "@/lib/axios";
import { getErrorMessage } from "@/lib/errors";

type Institution = {
  publicId: string;
  nombre: string;
  slug: string;
  codigo?: string | null;
  dominio?: string | null;
  maxUsers: number;
  usersCount: number;
  activa: boolean;
};

type SortKey = "nombre" | "slug" | "activa" | "users" | "maxUsers";
type SortDirection = "asc" | "desc";

type SecretariaForm = {
  id: string;
  nombres: string;
  apellidos: string;
  email: string;
  password: string;
};

type ProvisionForm = {
  institutionNombre: string;
  institutionSlug: string;
  institutionDominio: string;
  secretarias: SecretariaForm[];
};

const emptySecretaria = (): SecretariaForm => ({
  id: Math.random().toString(36).substr(2, 9),
  nombres: "",
  apellidos: "",
  email: "",
  password: "",
});

const emptyProvision: ProvisionForm = {
  institutionNombre: "",
  institutionSlug: "",
  institutionDominio: "",
  secretarias: [emptySecretaria()],
};

const slugPattern = /^[a-z0-9-]+$/;

const normalizeSlug = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-");

export default function SuperAdminDashboardPage() {
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("nombre");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [provisionForm, setProvisionForm] = useState<ProvisionForm>(emptyProvision);
  const [provisionSlugTouched, setProvisionSlugTouched] = useState(false);

  const [provisioning, setProvisioning] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [savingInstitutionId, setSavingInstitutionId] = useState<string | null>(null);
  const [editingInstitutionId, setEditingInstitutionId] = useState<string | null>(null);
  const [editingInstitutionNombre, setEditingInstitutionNombre] = useState("");
  const [editingInstitutionSlug, setEditingInstitutionSlug] = useState("");
  const [editingInstitutionDominio, setEditingInstitutionDominio] = useState("");
  const [editingMaxUsersId, setEditingMaxUsersId] = useState<string | null>(null);
  const [editingMaxUsersValue, setEditingMaxUsersValue] = useState<string>("");

  const [success, setSuccess] = useState<string | null>(null);
  const [selectedPeriodInstitution, setSelectedPeriodInstitution] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Institution | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const periodTrigger = useRef<HTMLButtonElement | null>(null);
  const closePeriods = () => { setSelectedPeriodInstitution(null); periodTrigger.current?.focus(); };
  const togglePeriods = (institutionId: string, trigger: HTMLButtonElement) => {
    periodTrigger.current = trigger;
    setSelectedPeriodInstitution(current => current === institutionId ? null : institutionId);
  };

  const handleDeleteInstitution = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await api.delete(`/institutions/${deleteTarget.publicId}`);
      setSuccess(`Institucion "${deleteTarget.nombre}" eliminada con todos sus datos.`);
      setDeleteTarget(null);
      setDeleteConfirmText("");
      await fetchInstitutions();
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo eliminar la institucion"));
    } finally {
      setDeleting(false);
    }
  };

  const fetchInstitutions = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<Institution[]>("/institutions");
      setInstitutions(res.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo cargar instituciones"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchInstitutions();
  }, []);

  const activeCount = useMemo(
    () => institutions.filter((inst) => inst.activa).length,
    [institutions],
  );

  const filteredInstitutions = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return institutions.filter((inst) => {
      const matchTerm =
        term.length === 0 ||
        inst.nombre.toLowerCase().includes(term) ||
        inst.slug.toLowerCase().includes(term) ||
        (inst.codigo || "").toLowerCase().includes(term);

      const matchStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && inst.activa) ||
        (statusFilter === "INACTIVE" && !inst.activa);

      return matchTerm && matchStatus;
    });
  }, [institutions, searchTerm, statusFilter]);

  const sortedInstitutions = useMemo(() => {
    const sorted = [...filteredInstitutions];
    sorted.sort((a, b) => {
      let left: string | number | boolean = "";
      let right: string | number | boolean = "";

      if (sortKey === "nombre") {
        left = a.nombre.toLowerCase();
        right = b.nombre.toLowerCase();
      } else if (sortKey === "slug") {
        left = a.slug.toLowerCase();
        right = b.slug.toLowerCase();
      } else if (sortKey === "activa") {
        left = a.activa;
        right = b.activa;
      } else if (sortKey === "users") {
        left = a.usersCount ?? 0;
        right = b.usersCount ?? 0;
      } else if (sortKey === "maxUsers") {
        left = a.maxUsers ?? 0;
        right = b.maxUsers ?? 0;
      }

      if (left < right) return sortDirection === "asc" ? -1 : 1;
      if (left > right) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [filteredInstitutions, sortDirection, sortKey]);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(sortedInstitutions.length / pageSize));
  }, [pageSize, sortedInstitutions.length]);

  const currentPage = Math.min(page, totalPages);
  const pagedInstitutions = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedInstitutions.slice(start, start + pageSize);
  }, [currentPage, pageSize, sortedInstitutions]);

  const handleSort = (nextKey: SortKey) => {
    setPage(1);
    if (nextKey === sortKey) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextKey);
    setSortDirection("asc");
  };

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return "";
    return sortDirection === "asc" ? " ↑" : " ↓";
  };



  const handleAddSecretaria = () => {
    setProvisionForm((p) => ({
      ...p,
      secretarias: [...p.secretarias, emptySecretaria()],
    }));
  };

  const handleRemoveSecretaria = (id: string) => {
    setProvisionForm((p) => ({
      ...p,
      secretarias: p.secretarias.filter((s) => s.id !== id),
    }));
  };

  const handleUpdateSecretaria = (id: string, field: keyof SecretariaForm, value: string) => {
    setProvisionForm((p) => ({
      ...p,
      secretarias: p.secretarias.map((s) => (s.id === id ? { ...s, [field]: value } : s)),
    }));
  };

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    setProvisioning(true);
    setSuccess(null);
    setError(null);

    if (!slugPattern.test(provisionForm.institutionSlug)) {
      setError("El slug solo permite minusculas, numeros y guiones (ej: colegio-norte)");
      setProvisioning(false);
      return;
    }

    if (provisionForm.secretarias.length === 0) {
      setError("Debe agregar al menos una secretaria");
      setProvisioning(false);
      return;
    }

    try {
      await api.post("/institutions/provision", {
        institution: {
          nombre: provisionForm.institutionNombre,
          slug: provisionForm.institutionSlug,
          dominio: provisionForm.institutionDominio.trim() || undefined,
        },
        secretarias: provisionForm.secretarias.map((s) => ({
          nombres: s.nombres,
          apellidos: s.apellidos,
          email: s.email,
          password: s.password,
        })),
      });
      setSuccess("Institucion provisionada con secretarias.");
      setProvisionForm(emptyProvision);
      setProvisionSlugTouched(false);
      await fetchInstitutions();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo provisionar la institucion"));
    } finally {
      setProvisioning(false);
    }
  };

  const handleToggleActive = async (inst: Institution) => {
    setTogglingId(inst.publicId);
    setSuccess(null);
    setError(null);
    try {
      await api.patch(`/institutions/${inst.publicId}`, {
        activa: !inst.activa,
      });
      setSuccess(`Institucion ${inst.activa ? "inactivada" : "activada"}.`);
      await fetchInstitutions();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo actualizar el estado"));
    } finally {
      setTogglingId(null);
    }
  };

  const handleEditInstitution = (inst: Institution) => {
    setEditingInstitutionId(inst.publicId);
    setEditingInstitutionNombre(inst.nombre);
    setEditingInstitutionSlug(inst.slug);
    setEditingInstitutionDominio(inst.dominio ?? "");
    setSuccess(null);
    setError(null);
  };

  const handleCancelEditInstitution = () => {
    setEditingInstitutionId(null);
    setEditingInstitutionNombre("");
    setEditingInstitutionSlug("");
    setEditingInstitutionDominio("");
  };

  const handleSaveInstitution = async (inst: Institution) => {
    const nombre = editingInstitutionNombre.trim();
    const slug = normalizeSlug(editingInstitutionSlug);

    if (nombre.length < 2) {
      setError("El nombre debe tener al menos 2 caracteres");
      return;
    }
    if (!slugPattern.test(slug)) {
      setError("El slug solo permite minusculas, numeros y guiones (ej: colegio-norte)");
      return;
    }
    const dominio = editingInstitutionDominio.trim();
    if (nombre === inst.nombre && slug === inst.slug && dominio === (inst.dominio ?? "")) {
      handleCancelEditInstitution();
      return;
    }

    setSavingInstitutionId(inst.publicId);
    setSuccess(null);
    setError(null);
    try {
      await api.patch(`/institutions/${inst.publicId}`, {
        nombre,
        slug,
        dominio: dominio || undefined,
      });
      setSuccess("Institucion actualizada correctamente.");
      handleCancelEditInstitution();
      await fetchInstitutions();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo actualizar la institucion"));
    } finally {
      setSavingInstitutionId(null);
    }
  };

  const handleEditMaxUsers = (inst: Institution) => {
    setEditingMaxUsersId(inst.publicId);
    setEditingMaxUsersValue(String(inst.maxUsers));
  };

  const handleSaveMaxUsers = async (inst: Institution) => {
    const nextMax = parseInt(editingMaxUsersValue, 10);
    if (isNaN(nextMax) || nextMax < 1) {
      setError("El límite debe ser un número mayor a 0");
      return;
    }
    if (nextMax === inst.maxUsers) {
      setEditingMaxUsersId(null);
      return;
    }

    setSuccess(null);
    setError(null);
    try {
      await api.patch(`/institutions/${inst.publicId}`, {
        maxUsers: nextMax,
      });
      setSuccess(`Límite de usuarios actualizado a ${nextMax}.`);
      setEditingMaxUsersId(null);
      await fetchInstitutions();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "No se pudo actualizar el límite"));
    }
  };

  return (
    <main className="min-h-screen min-w-0 bg-rec-bg-base p-3 sm:p-6 md:p-8">
      <section className="mx-auto min-w-0 max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 border-b border-rec-border-default pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rec-earth">Administración global</p>
              <h1 className="mt-1 text-2xl font-semibold text-rec-text-primary sm:text-3xl">Instituciones</h1>
              <p className="mt-1 text-sm text-rec-text-muted">
                {loading
                  ? "Cargando colegios…"
                  : error
                  ? "No se pudo leer el censo. El aislamiento entre colegios no cambia."
                  : `${institutions.length} ${institutions.length === 1 ? "institución" : "instituciones"} · ${activeCount} ${activeCount === 1 ? "activa" : "activas"} · ${institutions.length - activeCount} ${institutions.length - activeCount === 1 ? "inactiva" : "inactivas"}. El aislamiento entre colegios no cambia.`}
              </p>
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
              <ThemeToggle />
              <a
                href="/profile"
                className="rounded-lg bg-rec-info-bg-strong px-4 py-2 text-sm font-semibold text-rec-info-text hover:bg-rec-info-hover"
              >
                📋 Mi Perfil
              </a>
            </div>
          </div>


        </header>

        <section className="grid min-w-0 gap-6">
          <form onSubmit={handleProvision} className="min-w-0 rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-3 shadow-sm sm:p-5">
            <h2 className="text-sm font-semibold text-rec-text-primary">Nuevo colegio</h2>
            <p className="mt-1 text-sm text-rec-text-muted">Crea la institución y al menos una secretaría. El aislamiento entre colegios no cambia.</p>

            <div className="mt-4 grid min-w-0 gap-3">
              <input
                value={provisionForm.institutionNombre}
                onChange={(e) => {
                  const institutionNombre = e.target.value;
                  setProvisionForm((p) => ({
                    ...p,
                    institutionNombre,
                    institutionSlug: provisionSlugTouched
                      ? p.institutionSlug
                      : normalizeSlug(institutionNombre),
                  }));
                }}
                placeholder="Nombre de la institución"
                aria-label="Nombre de la institución"
                className="min-h-11 min-w-0 w-full rounded-lg border border-rec-border-default px-3 text-sm"
                required
              />
              <input
                value={provisionForm.institutionSlug}
                onChange={(e) => {
                  const institutionSlug = normalizeSlug(e.target.value);
                  setProvisionForm((p) => ({ ...p, institutionSlug }));
                  setProvisionSlugTouched(institutionSlug.length > 0);
                }}
                placeholder="Identificador, por ejemplo colegio-norte"
                aria-label="Identificador del colegio"
                className="min-h-11 min-w-0 w-full rounded-lg border border-rec-border-default px-3 text-sm"
                required
              />
              <input
                value={provisionForm.institutionDominio}
                onChange={(e) =>
                  setProvisionForm((p) => ({ ...p, institutionDominio: e.target.value.trim().toLowerCase().replace(/^@+/, "") }))
                }
                placeholder="Dominio de correo, por ejemplo colegio.edu.co"
                aria-label="Dominio de correo"
                className="min-h-11 min-w-0 w-full rounded-lg border border-rec-border-default px-3 text-sm"
              />
              <div className="h-px bg-rec-bg-subtle" />
              <h3 className="font-semibold text-rec-text-secondary">Secretarias</h3>

              {provisionForm.secretarias.map((secretaria, idx) => (
                <div key={secretaria.id} className="grid min-w-0 gap-2 rounded-lg border border-rec-border-default bg-rec-bg-base p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-rec-text-subtle">Secretaria {idx + 1}</span>
                    {provisionForm.secretarias.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSecretaria(secretaria.id)}
                        className="text-xs font-semibold text-rec-danger-text hover:text-rec-danger-text"
                      >
                        ✕ Remover
                      </button>
                    )}
                  </div>
                  <input
                    value={secretaria.nombres}
                    onChange={(e) => handleUpdateSecretaria(secretaria.id, "nombres", e.target.value)}
                    placeholder="Nombres"
                    aria-label={`Nombres de secretaría ${idx + 1}`}
                    className="min-w-0 w-full rounded-lg border border-rec-border-strong px-3 py-2 text-sm"
                    required
                  />
                  <input
                    value={secretaria.apellidos}
                    onChange={(e) => handleUpdateSecretaria(secretaria.id, "apellidos", e.target.value)}
                    placeholder="Apellidos"
                    aria-label={`Apellidos de secretaría ${idx + 1}`}
                    className="min-w-0 w-full rounded-lg border border-rec-border-strong px-3 py-2 text-sm"
                    required
                  />
                  <input
                    type="email"
                    value={secretaria.email}
                    onChange={(e) => handleUpdateSecretaria(secretaria.id, "email", e.target.value)}
                    placeholder="Correo"
                    aria-label={`Correo de secretaría ${idx + 1}`}
                    className="min-w-0 w-full rounded-lg border border-rec-border-strong px-3 py-2 text-sm"
                    required
                  />
                  <input
                    type="password"
                    value={secretaria.password}
                    onChange={(e) => handleUpdateSecretaria(secretaria.id, "password", e.target.value)}
                    placeholder="Contraseña"
                    aria-label={`Contraseña inicial de secretaría ${idx + 1}`}
                    className="min-w-0 w-full rounded-lg border border-rec-border-strong px-3 py-2 text-sm"
                    required
                  />
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddSecretaria}
                className="mt-2 rounded-lg border border-rec-border-strong px-3 py-2 text-sm font-semibold text-rec-text-secondary hover:bg-rec-bg-muted"
              >
                + Agregar secretaria
              </button>
            </div>

            <button
              type="submit"
              disabled={provisioning}
              className="mt-4 rounded-lg bg-rec-primary-strong px-4 py-2 text-sm font-semibold text-rec-text-on-media disabled:opacity-60"
            >
              {provisioning ? "Provisionando..." : "Provisionar"}
            </button>
          </form>
        </section>

        <section className="min-w-0 rounded-2xl border border-rec-border-default bg-rec-bg-elevated p-3 shadow-sm sm:p-4 md:p-6">
          <h2 className="text-lg font-bold text-rec-text-primary">Instituciones registradas</h2>
          <p className="mt-1 text-sm text-rec-text-subtle">Gestion operativa con activacion e inactivacion.</p>

          <div className="mt-4 grid min-w-0 gap-3 md:grid-cols-3">
            <input
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setPage(1); setSelectedPeriodInstitution(null); }}
              placeholder="Buscar por nombre, identificador o código"
              aria-label="Buscar colegio"
              className="min-w-0 w-full rounded-lg border border-rec-border-strong px-3 py-2 text-sm"
            />
            <select
              value={statusFilter}
              aria-label="Filtrar colegios por estado"
              onChange={(e) => { setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE"); setPage(1); setSelectedPeriodInstitution(null); }}
              className="min-w-0 w-full rounded-lg border border-rec-border-strong px-3 py-2 text-sm"
            >
              <option value="ALL">Todos los estados</option>
              <option value="ACTIVE">Solo activas</option>
              <option value="INACTIVE">Solo inactivas</option>
            </select>
          </div>

          {loading ? <p className="mt-4 text-sm text-rec-text-subtle">Cargando...</p> : null}
          {error ? <p className="mt-4 text-sm text-rec-danger-text">{error}</p> : null}
          {success ? <p className="mt-4 text-sm text-rec-success-text">{success}</p> : null}
          {!loading && !error ? (
            <p className="mt-2 text-xs text-rec-text-subtle">
              Mostrando {sortedInstitutions.length} de {institutions.length} instituciones.
            </p>
          ) : null}

          {!loading && !error ? (
            <ul className="mt-4 divide-y divide-rec-border-default border-y border-rec-border-default lg:hidden">
              {pagedInstitutions.map((inst) => (
                <li key={`card-${inst.publicId}`} className="space-y-2 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-rec-text-primary">{inst.nombre}</p>
                      <p className="break-words text-xs text-rec-text-muted">{inst.slug} · {inst.dominio || "sin dominio"}</p>
                    </div>
                    <span className="text-xs font-semibold text-rec-text-secondary">{inst.activa ? "Activa" : "Inactiva"}</span>
                  </div>
                  <p className="text-sm text-rec-text-secondary">{inst.usersCount} de {inst.maxUsers} usuarios</p>
                  <div className="flex flex-wrap gap-3 text-sm font-semibold">
                    <button type="button" className="text-rec-primary" onClick={() => handleEditInstitution(inst)}>Editar</button>
                    <button type="button" className="text-rec-text-secondary" aria-label={`Períodos de ${inst.nombre}`} aria-expanded={selectedPeriodInstitution === inst.publicId} aria-controls={selectedPeriodInstitution === inst.publicId ? `periods-${inst.publicId}` : undefined} onClick={event => togglePeriods(inst.publicId, event.currentTarget)}>{selectedPeriodInstitution === inst.publicId ? "Ocultar períodos" : "Períodos"}</button>
                    <button type="button" className="text-rec-text-secondary" onClick={() => void handleToggleActive(inst)}>{inst.activa ? "Inactivar" : "Activar"}</button>
                    <button type="button" className="text-rec-danger-text" onClick={() => { setDeleteTarget(inst); setDeleteConfirmText(""); }}>Eliminar</button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {!loading && !error ? (
            <div className="mt-4 hidden overflow-x-auto lg:block">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-rec-border-default text-rec-text-subtle">
                    <th className="py-2 pr-4">
                      <button onClick={() => handleSort("nombre")} className="font-semibold">
                        Institucion{sortIndicator("nombre")}
                      </button>
                    </th>
                    <th className="py-2 pr-4">
                      <button onClick={() => handleSort("slug")} className="font-semibold">
                        Slug{sortIndicator("slug")}
                      </button>
                    </th>
                    <th className="py-2 pr-4 font-semibold">Dominio</th>
                    <th className="py-2 pr-4">
                      <button onClick={() => handleSort("users")} className="font-semibold">
                        Usuarios{sortIndicator("users")}
                      </button>
                    </th>
                    <th className="py-2 pr-4">
                      <button onClick={() => handleSort("maxUsers")} className="font-semibold">
                        Limite{sortIndicator("maxUsers")}
                      </button>
                    </th>
                    <th className="py-2 pr-4">
                      <button onClick={() => handleSort("activa")} className="font-semibold">
                        Estado{sortIndicator("activa")}
                      </button>
                    </th>
                    <th className="py-2 pr-4 font-semibold">Periodo</th>
                    <th className="py-2 pr-4">Accion</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedInstitutions.map((inst, idx) => (
                    <tr key={inst.publicId ?? `inst-${idx}`} className="border-b border-rec-border-subtle text-rec-text-secondary">
                      <td className="py-3 pr-4" data-label="Institución">
                        {editingInstitutionId === inst.publicId ? (
                          <input
                            value={editingInstitutionNombre}
                            onChange={(e) => setEditingInstitutionNombre(e.target.value)}
                            className="w-52 rounded-md border border-rec-border-strong px-2 py-1 text-xs"
                            autoFocus
                          />
                        ) : (
                          inst.nombre
                        )}
                      </td>
                      <td className="py-3 pr-4" data-label="Slug">
                        {editingInstitutionId === inst.publicId ? (
                          <input
                            value={editingInstitutionSlug}
                            onChange={(e) => setEditingInstitutionSlug(normalizeSlug(e.target.value))}
                            className="w-52 rounded-md border border-rec-border-strong px-2 py-1 text-xs"
                          />
                        ) : (
                          inst.slug
                        )}
                      </td>
                      <td className="py-3 pr-4" data-label="Dominio">
                        {editingInstitutionId === inst.publicId ? (
                          <input
                            value={editingInstitutionDominio}
                            onChange={(e) => setEditingInstitutionDominio(e.target.value.trim().toLowerCase().replace(/^@+/, ""))}
                            placeholder="dominio.edu.co"
                            className="w-44 rounded-md border border-rec-border-strong px-2 py-1 text-xs"
                          />
                        ) : (
                          <span className="text-xs text-rec-text-subtle">{inst.dominio || "—"}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4" data-label="Usuarios">{inst.usersCount}</td>
                      <td className="py-3 pr-4" data-label="Límite">
                        {editingMaxUsersId === inst.publicId ? (
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min="1"
                              value={editingMaxUsersValue}
                              onChange={(e) => setEditingMaxUsersValue(e.target.value)}
                              className="w-16 rounded-md border border-rec-border-strong px-2 py-1 text-xs"
                              autoFocus
                            />
                            <button
                              onClick={() => void handleSaveMaxUsers(inst)}
                              className="rounded-md bg-rec-primary px-2 py-1 text-xs font-semibold text-rec-text-on-media hover:bg-rec-primary-strong"
                            >
                              ✓
                            </button>
                            <button
                              onClick={() => setEditingMaxUsersId(null)}
                              className="rounded-md border border-rec-border-strong px-2 py-1 text-xs hover:bg-rec-bg-muted"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => handleEditMaxUsers(inst)}
                            className="text-xs font-semibold text-rec-info-text hover:underline"
                          >
                            {inst.maxUsers} ↻
                          </button>
                        )}
                      </td>
                      <td className="py-3 pr-4" data-label="Estado">{inst.activa ? "Activa" : "Inactiva"}</td>
                      <td className="py-3 pr-4" data-label="Periodo">
                        <button
                          onClick={event => togglePeriods(inst.publicId, event.currentTarget)}
                          aria-label={`Períodos de ${inst.nombre}`}
                          aria-expanded={selectedPeriodInstitution === inst.publicId}
                          aria-controls={selectedPeriodInstitution === inst.publicId ? `periods-${inst.publicId}` : undefined}
                          className="text-xs font-semibold text-rec-info-text hover:underline"
                        >
                          {selectedPeriodInstitution === inst.publicId ? "Ocultar" : "Períodos"} ▾
                        </button>
                      </td>
                      <td className="py-3 pr-4" data-label="Acciones">
                        {editingInstitutionId === inst.publicId ? (
                          <div className="flex gap-2">
                            <button
                              onClick={() => void handleSaveInstitution(inst)}
                              disabled={savingInstitutionId === inst.publicId}
                              className="rounded-md bg-rec-primary px-3 py-1 text-xs font-semibold text-rec-text-on-media hover:bg-rec-primary-strong disabled:opacity-60"
                            >
                              {savingInstitutionId === inst.publicId ? "Guardando..." : "Guardar"}
                            </button>
                            <button
                              onClick={handleCancelEditInstitution}
                              disabled={savingInstitutionId === inst.publicId}
                              className="rounded-md border border-rec-border-strong px-3 py-1 text-xs font-semibold hover:bg-rec-bg-base disabled:opacity-60"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              onClick={() => handleEditInstitution(inst)}
                              disabled={
                                togglingId === inst.publicId ||
                                editingMaxUsersId === inst.publicId ||
                                savingInstitutionId === inst.publicId
                              }
                              className="rounded-md border border-rec-border-strong px-3 py-1 text-xs font-semibold hover:bg-rec-bg-base disabled:opacity-60"
                            >
                              Editar
                            </button>
                            <button
                              onClick={() => void handleToggleActive(inst)}
                              disabled={
                                togglingId === inst.publicId ||
                                editingMaxUsersId === inst.publicId ||
                                editingInstitutionId === inst.publicId ||
                                savingInstitutionId === inst.publicId
                              }
                              className="rounded-md border border-rec-border-strong px-3 py-1 text-xs font-semibold hover:bg-rec-bg-base disabled:opacity-60"
                            >
                              {togglingId === inst.publicId
                                ? "Actualizando..."
                                : inst.activa
                                ? "Inactivar"
                                : "Activar"}
                            </button>
                            <button
                              onClick={() => { setDeleteTarget(inst); setDeleteConfirmText(""); }}
                              disabled={
                                editingInstitutionId === inst.publicId ||
                                savingInstitutionId === inst.publicId
                              }
                              className="rounded-md border border-rec-danger-border px-3 py-1 text-xs font-semibold text-rec-danger-text hover:bg-rec-danger-bg disabled:opacity-60"
                            >
                              Eliminar
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

            </div>
          ) : null}

          {!loading && !error && pagedInstitutions.filter(inst => inst.publicId === selectedPeriodInstitution).map(inst => (
            <InstitutionPeriodsPanel key={inst.publicId} institutionId={inst.publicId} institutionName={inst.nombre} onClose={closePeriods} />
          ))}

          {!loading && !error && sortedInstitutions.length === 0 ? (
            <p className="mt-4 text-sm text-rec-text-subtle">No hay instituciones para los filtros aplicados.</p>
          ) : null}

          {!loading && !error && sortedInstitutions.length > 0 ? (
            <div className="mt-4 flex flex-col gap-3 border-t border-rec-border-default pt-3 text-sm text-rec-text-muted md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2">
                <span>Filas por pagina</span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                  className="rounded-md border border-rec-border-strong px-2 py-1"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  className="rounded-md border border-rec-border-strong px-3 py-1 disabled:opacity-50"
                >
                  Anterior
                </button>
                <span>
                  Página {currentPage} de {totalPages}
                </span>
                <button
                  onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages}
                  className="rounded-md border border-rec-border-strong px-3 py-1 disabled:opacity-50"
                >
                  Siguiente
                </button>
              </div>
            </div>
          ) : null}
        </section>
      </section>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rec-text-primary/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-rec-danger-border bg-rec-bg-elevated p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rec-danger-bg-strong">
                <svg className="h-5 w-5 text-rec-danger-text" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-bold text-rec-text-primary">Eliminar institucion</h3>
                <p className="text-sm text-rec-text-muted">{deleteTarget.nombre}</p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-rec-danger-border bg-rec-danger-bg p-4">
              <p className="text-sm font-semibold text-rec-danger-text">Esta accion es IRREVERSIBLE.</p>
              <p className="mt-1 text-xs text-rec-danger-text">
                Se eliminara permanentemente:
              </p>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-rec-danger-text">
                <li>Todos los usuarios ({deleteTarget.usersCount})</li>
                <li>Grados, grupos y materias</li>
                <li>Periodos academicos y notas</li>
                <li>Materiales de estudio y horarios</li>
                <li>Mensajes, notificaciones y feedback</li>
                <li>Solicitudes de recuperacion</li>
              </ul>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-rec-text-secondary">
                Escribe <span className="font-bold text-rec-danger-text">{deleteTarget.nombre}</span> para confirmar:
              </label>
              <input
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={deleteTarget.nombre}
                className="mt-1 w-full rounded-lg border border-rec-border-strong px-3 py-2 text-sm"
                autoFocus
              />
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => { setDeleteTarget(null); setDeleteConfirmText(""); }}
                disabled={deleting}
                className="rounded-lg border border-rec-border-strong px-4 py-2 text-sm font-semibold text-rec-text-secondary hover:bg-rec-bg-base disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                onClick={() => void handleDeleteInstitution()}
                disabled={deleteConfirmText !== deleteTarget.nombre || deleting}
                className="rounded-lg bg-rec-danger-solid px-4 py-2 text-sm font-semibold text-rec-text-on-media hover:bg-rec-danger-solid-hover disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {deleting ? "Eliminando..." : "Eliminar permanentemente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
