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
    accent: "apple",
  },
] as const;

/** Conceptual workflow, not a live school or a screenshot of product data. */
export default function AcademicJourney() {
  return (
    <section className={styles.journey} aria-labelledby="journey-title">
      <div className={styles.art} aria-hidden="true">
        <div className={styles.orbit} />
        <svg
          className={styles.apple}
          data-testid="journey-apple"
          width="240"
          height="240"
          viewBox="0 0 240 240"
          fill="none"
          focusable="false"
        >
          <path
            d="M119 75c-22-22-75-27-87 17-13 48 24 102 54 102 16 0 22-9 34-9s19 9 35 9c30 0 68-54 54-102-12-44-65-39-90-17Z"
            fill="#8f332d"
            transform="translate(0 12)"
          />
          <path
            d="M119 75c-22-22-75-27-87 17-13 48 24 102 54 102 16 0 22-9 34-9s19 9 35 9c30 0 68-54 54-102-12-44-65-39-90-17Z"
            fill="#de4d3f"
            stroke="#f2917f"
            strokeWidth="2"
          />
          <path d="M119 76c-2-24 7-41 20-56" stroke="#d8a68e" strokeWidth="9" strokeLinecap="round" />
          <path d="M129 51c9-28 33-33 55-30-8 28-24 43-55 30Z" fill="#75c585" />
          <path d="M84 82c-17-2-30 9-33 25" stroke="#f4a491" strokeWidth="7" strokeLinecap="round" />
          <path d="M76 120h88M88 138h64M104 156h32" stroke="#ffe0d9" strokeWidth="5" strokeLinecap="round" opacity=".8" />
        </svg>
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
