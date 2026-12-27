"""What the school privacy page says (#school-privacy, #school-privacy/fr), as data.

tools/testing/test_school_page.py compares this file with the code and fails when they differ:
  - LIMITS with the constants of server_code/ClassRoom.py
  - STORED: every column of every class table in anvil.yaml is named exactly once, and nothing else
  - OUTSIDE: every web address the pages can contact is listed
So: change the code, and this page has to change with it.
"""

LIMITS = {"days": [7, 14, 30], "max_days": 60, "door_hours": 2, "code_len": 8, "way_back_minutes": 30, "max_films": 6,
          "plain_mb": 1.5, "full_mb": 8, "room_mb": 200, "premiere_days": [1, 3, 7], "premiere_len": 12}

# (columns, English: what / why, French: what / why)
STORED = [
    (["class_members.name", "class_members.group"],
     ("The first name or animal name a child typed, and the group", "So the teacher knows whose film it is. Last names are never asked."),
     ("Le prénom ou le nom d'animal choisi par l'enfant, et son groupe", "Pour savoir à qui est le film. Le nom de famille n'est jamais demandé.")),
    (["class_films.title", "class_films.file", "class_films.thumb", "class_films.dur", "class_films.scenes", "class_films.size", "class_films.uid",
      "class_films.group", "class_films.shown", "class_films.voices", "class_films.pictures"],
     ("The films a child hands in: title, a small still, moves, speech bubbles, length", "So the teacher can watch and download them. Films that aren't handed in stay on the child's device."),
     ("Les films remis par l'enfant : titre, petite image, mouvements, bulles, durée", "Pour que l'enseignant puisse les voir et les télécharger. Un film non remis reste sur l'appareil de l'enfant.")),
    (["class_pairs.title", "class_pairs.file", "class_pairs.size", "class_pairs.turn", "class_pairs.version", "class_pairs.uid"],
     ("A film two children of one group are making together", "To pass it from one tablet to the other."),
     ("Un film que deux enfants d'un même groupe font ensemble", "Pour le passer d'une tablette à l'autre.")),
    (["class_members.uid", "class_members.secret", "class_members.way_back", "class_members.way_until"],
     ("A random number and a scrambled key for the child's browser", "So a child gets back into the class without a password."),
     ("Un numéro au hasard et une clé brouillée pour le navigateur de l'enfant", "Pour revenir dans la classe sans mot de passe.")),
    (["class_rooms.name", "class_rooms.task", "class_rooms.starter", "class_rooms.code", "class_rooms.key", "class_rooms.door_until", "class_rooms.voices",
      "class_rooms.pictures", "class_rooms.days", "class_rooms.seq"],
     ("The class: the name the teacher gave it, the task, the code and the switches", "To run the class. The school's name is not needed."),
     ("La classe : le nom choisi par l'enseignant, la consigne, le code et les réglages", "Pour faire fonctionner la classe. Le nom de l'école n'est pas nécessaire.")),
    (["class_premieres.key", "class_premieres.title", "class_premieres.note", "class_premieres.films", "class_premieres.names"],
     ("A premiere, if the teacher opens one: its title and the films picked", "So families can watch with a link."),
     ("Une première, si l'enseignant en ouvre une : son titre et les films choisis", "Pour que les familles puissent regarder avec un lien.")),
    (["class_members.joined", "class_films.handed", "class_pairs.updated", "class_premieres.created", "class_premieres.expires", "class_rooms.created",
      "class_rooms.erase_at"],
     ("The times when something was joined, handed in, opened or will be erased", "To put things in order and to erase on time."),
     ("Les heures d'arrivée, de remise, d'ouverture et d'effacement", "Pour mettre de l'ordre et effacer à temps.")),
]
# Links between rows (which film is whose): said in one sentence on the page, not a kind of data of their own.
LINKS = ["class_members.room", "class_films.room", "class_films.member", "class_pairs.room", "class_pairs.mover", "class_pairs.voice", "class_premieres.room",
         "class_rooms.owner"]

# web address -> (English, French)
OUTSIDE = {
    "anvil.works": ("Anvil (anvil.works), a company in the United Kingdom, runs the servers and the database behind ToonyLoony. Like every web server they see the internet address of a visitor.",
                    "Anvil (anvil.works), une entreprise du Royaume-Uni, exploite les serveurs et la base de données de ToonyLoony. Comme tout serveur web, ils voient l'adresse internet du visiteur."),
    "prepsto.com": ("Prepsto (prepsto.com), our own feedback form: a small script loads with each page. Nothing is sent unless somebody writes and sends a message.",
                    "Prepsto (prepsto.com), notre formulaire de commentaires : un petit script se charge avec chaque page. Rien n'est envoyé tant que personne n'écrit et n'envoie un message."),
    "youtube-nocookie.com": ("YouTube, only on the front page and only after somebody presses play on a video about ToonyLoony.",
                             "YouTube, seulement sur la page d'accueil et seulement si quelqu'un lance une vidéo sur ToonyLoony."),
    "accounts.google.com": ("Google, only when an adult chooses \"Continue with Google\" to sign in.",
                            "Google, seulement quand un adulte choisit « Continue with Google » pour se connecter."),
    "stripe.com": ("Stripe, only when an adult pays for something.", "Stripe, seulement quand un adulte paie quelque chose."),
}

TEXT = {
    "en": {
        "title": "What ToonyLoony stores in a class",
        "lead": "For principals, teachers and parents. ToonyLoony is a cartoon studio in the web browser. A teacher (16 or older, with an account) opens a class; children join with a code and a first name or an animal name.",
        "never": "What we never ask a child for",
        "never_list": ["No last name, email, password, phone number, birthday or photo of themselves.", "No account. Nothing about a child exists before they join, or after the class is erased.",
                       "No adverts, no chat, no comments, no likes, no public profiles. Children can't contact strangers and strangers can't contact them."],
        "device": "What stays on the child's device",
        "device_list": ["Everything a child makes is kept in that browser: characters, films, recordings and pictures. We don't receive it.",
                        "A film leaves the device when the child hands it in or passes it to a partner in the same group.",
                        "Recorded voices, uploaded sounds, own pictures and paper drawings stay behind even then, unless the teacher switches them on for the class after reading what that means. Both switches start off."],
        "stored": "What is stored on our server", "what": "What", "why": "Why",
        "links": "The rows are linked, so it is known which film belongs to which name in which class, and the class to the teacher's account.",
        "error": "If a page breaks, an error report is stored with the technical message, the page's address and the time. We don't put names or films in it.",
        "who": "Who can see it",
        "who_list": ["The teacher who opened the class: everything in it.", "A child: their own films, their group's films and names, and films the teacher shows to the class.",
                     "Families: only if the teacher opens a premiere, only the films picked there, and only until the link stops (1, 3 or 7 days). First names are off unless the teacher switches them on.",
                     "Other classes and visitors: nothing. ToonyLoony has no screen where its maker looks at classes; whoever runs the server can technically reach the database, as with any online service."],
        "long": "How long",
        "long_list": ["The teacher picks 7, 14 or 30 days when the class opens. The date is on every child's class page. It can be moved, but never past 60 days after the class opened.",
                      "On that day nobody can open the class any more. The data itself is deleted the next time anybody opens ToonyLoony, because the app has no night shift that does it at the exact minute.",
                      "The teacher can erase the class at any moment. A child can take back a film, or take out everything of their own.",
                      "The server company makes backups. Ask us how long those are kept before you rely on it.",
                      "What the teacher downloads (one zip file) is then the school's to look after."],
        "outside": "Other services involved",
        "safety": "How it is guarded",
        "safety_list": ["The class code has 8 random letters and numbers, and guessing is slowed down. The door closes by itself after 2 hours; the teacher can close it at once, make a new code and take a child out.",
                        "The connection is encrypted (https). The key in a child's browser is stored scrambled on our side.", "A child can have up to 6 films handed in; one class holds up to 200 MB."],
        "yours": "What the school has to decide",
        "yours_text": "We describe what the software does. We don't claim that this meets a particular law, such as Québec's Law 25, the GDPR or COPPA: whether you need the consent of parents, an agreement with us or an assessment is for the school to check. Write to support@addanapp.com with questions.",
        "print": "Print this page", "other": "Lire en français", "dated": "This page is tested against the software every time the software changes."},
    "fr": {
        "title": "Ce que ToonyLoony conserve dans une classe",
        "lead": "Pour les directions, les enseignants et les parents. ToonyLoony est un studio de dessins animés dans le navigateur web. Un enseignant (16 ans ou plus, avec un compte) ouvre une classe ; les enfants entrent avec un code et un prénom ou un nom d'animal.",
        "never": "Ce que nous ne demandons jamais à un enfant",
        "never_list": ["Pas de nom de famille, de courriel, de mot de passe, de téléphone, de date de naissance ni de photo de lui-même.", "Pas de compte. Rien n'existe sur l'enfant avant son arrivée, ni après l'effacement de la classe.",
                       "Pas de publicité, de clavardage, de commentaires, de mentions « j'aime » ni de profil public. Les enfants ne peuvent pas joindre d'inconnus, et l'inverse non plus."],
        "device": "Ce qui reste sur l'appareil de l'enfant",
        "device_list": ["Tout ce que l'enfant crée reste dans ce navigateur : personnages, films, enregistrements et images. Nous ne le recevons pas.",
                        "Un film quitte l'appareil quand l'enfant le remet ou le passe à un partenaire de son groupe.",
                        "Même alors, les voix enregistrées, les sons ajoutés, les images personnelles et les dessins sur papier restent sur l'appareil, sauf si l'enseignant les autorise pour la classe après avoir lu ce que cela signifie. Les deux réglages sont désactivés au départ."],
        "stored": "Ce qui est conservé sur notre serveur", "what": "Quoi", "why": "Pourquoi",
        "links": "Ces éléments sont reliés : on sait quel film appartient à quel nom dans quelle classe, et quelle classe appartient au compte de l'enseignant.",
        "error": "Si une page cesse de fonctionner, un rapport d'erreur est conservé avec le message technique, l'adresse de la page et l'heure. Nous n'y mettons ni nom ni film.",
        "who": "Qui peut le voir",
        "who_list": ["L'enseignant qui a ouvert la classe : tout ce qu'elle contient.", "Un enfant : ses films, les films et les noms de son groupe, et les films que l'enseignant montre à la classe.",
                     "Les familles : seulement si l'enseignant ouvre une première, seulement les films choisis, et seulement jusqu'à la fin du lien (1, 3 ou 7 jours). Les prénoms sont masqués, sauf si l'enseignant les affiche.",
                     "Les autres classes et les visiteurs : rien. ToonyLoony n'a aucun écran où son créateur regarde les classes ; la personne qui gère le serveur peut techniquement accéder à la base de données, comme pour tout service en ligne."],
        "long": "Pendant combien de temps",
        "long_list": ["L'enseignant choisit 7, 14 ou 30 jours à l'ouverture. La date est affichée sur la page de classe de chaque enfant. Elle peut changer, mais jamais dépasser 60 jours après l'ouverture.",
                      "Ce jour-là, plus personne ne peut ouvrir la classe. Les données sont supprimées dès que quelqu'un ouvre ToonyLoony ensuite, car l'application n'a pas de tâche de nuit qui le ferait à la minute près.",
                      "L'enseignant peut effacer la classe à tout moment. Un enfant peut reprendre un film, ou retirer tout ce qui est à lui.",
                      "L'entreprise qui héberge le serveur fait des copies de sauvegarde. Demandez-nous combien de temps elles sont gardées avant de vous y fier.",
                      "Ce que l'enseignant télécharge (un fichier zip) est ensuite sous la responsabilité de l'école."],
        "outside": "Les autres services concernés",
        "safety": "Comment c'est protégé",
        "safety_list": ["Le code de classe a 8 lettres et chiffres au hasard, et les essais répétés sont ralentis. La porte se ferme seule après 2 heures ; l'enseignant peut la fermer tout de suite, changer le code et retirer un enfant.",
                        "La connexion est chiffrée (https). La clé du navigateur de l'enfant est brouillée de notre côté.", "Un enfant peut remettre jusqu'à 6 films ; une classe contient au plus 200 Mo."],
        "yours": "Ce que l'école doit décider",
        "yours_text": "Nous décrivons ce que fait le logiciel. Nous n'affirmons pas qu'il respecte une loi en particulier, comme la Loi 25 du Québec, le RGPD ou la COPPA : c'est à l'école de vérifier s'il faut le consentement des parents, une entente avec nous ou une évaluation. Pour toute question : support@addanapp.com.",
        "print": "Imprimer cette page", "other": "Read in English", "dated": "Cette page est vérifiée par rapport au logiciel à chaque modification du logiciel."},
}
