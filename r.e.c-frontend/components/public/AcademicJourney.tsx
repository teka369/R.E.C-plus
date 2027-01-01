import styles from "./AcademicJourney.module.css";

const steps = [
  {
    role: "Secretaría",
    title: "Organiza",
    detail: "Define períodos, grupos y horarios.",
    icon: "01",
    accent: "leaf",
  },
  {
    role: "Docentes",
    title: "Acompañan",
    detail: "Registran notas, materiales y recuperaciones.",
    icon: "02",
    accent: "earth",
  },
  {
    role: "Estudiantes",
    title: "Aprenden",
    detail: "Consultan su progreso, materiales y horarios.",
    icon: "03",
    accent: "coral",
  },
] as const;

/** Conceptual workflow, not a live school or a screenshot of product data. */
export default function AcademicJourney() {
  return (
    <section className={styles.journey} aria-labelledby="journey-title">
      <div className={styles.art} aria-hidden="true">
        <div className={styles.emblem} data-testid="journey-emblem" />
      </div>
      <div className={styles.content}>
        <p className={styles.eyebrow}>Una jornada conectada</p>
        <h2 id="journey-title" className={styles.title}>Cada rol, su momento.</h2>
        <p className={styles.caption}>Ejemplo de flujo académico, no datos reales.</p>
        <ol className={styles.steps} role="list">
          {steps.map(({ role, title, detail, icon, accent }) => (
            <li key={role} className={styles.step} data-accent={accent}>
              <span aria-hidden="true" className={styles.number}>{icon}</span>
              <div className={styles.stepText}>
                <p className={styles.role}>{role}</p>
                <p className={styles.stepTitle}>{title}</p>
                <p className={styles.detail}>{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
