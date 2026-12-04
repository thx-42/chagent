import { Card, CardTitle } from "../ui/card.tsx";

const linkClass =
  "font-semibold text-accent underline-offset-4 hover:underline";

export function NextStepsCard() {
  return (
    <Card className="flex flex-col gap-3 border-accent bg-accent-soft">
      <CardTitle>Prochaines étapes</CardTitle>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
        <li>
          <a href="#profil" className={linkClass}>
            Ajouter une photo de profil
          </a>{" "}
          pour être reconnu dans les conversations.
        </li>
        <li>
          <a href="#securite" className={linkClass}>
            Ajouter une passkey
          </a>{" "}
          sur un autre appareil : si vous perdez un appareil ou votre mot de
          passe, vous pourrez toujours vous connecter.
        </li>
        <li>
          <strong>Installer sur l’écran d’accueil de l’iPhone :</strong> ouvrez
          chagent dans Safari, touchez le bouton Partager, puis « Sur l’écran
          d’accueil ». L’application s’ouvre alors en plein écran, comme une
          application native.
        </li>
      </ul>
    </Card>
  );
}
