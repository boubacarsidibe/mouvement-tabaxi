import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommunityService } from '../core/community.service';
import { WhatsappLink } from '../shared/whatsapp-link';

/**
 * Page d'accueil publique. L'illustration du mouvement occupe tout le haut de page, le titre est posé sur le ciel ;
 * les sections suivantes alternent vert profond, vert pâle et illustration, avec le motif en losanges de la carte
 * de membre. Les styles sont dans `styles.css`, bloc « Accueil » (classes `home-*`).
 */
@Component({
  selector: 'app-public-page',
  imports: [RouterLink, WhatsappLink],
  template: `
    <main class="home">
      <div class="home-ribbon" aria-hidden="true"></div>

      <header class="home-hero">
        <img
          class="home-hero-art"
          src="hero-tabaxi.jpg"
          srcset="hero-tabaxi-900.webp 900w, hero-tabaxi-1800.webp 1800w"
          sizes="(min-width: 761px) 2270px, 1000px"
          width="1800"
          height="675"
          fetchpriority="high"
          decoding="async"
          alt="Citoyens réunis face à Dakar et aux territoires du Sénégal"
        />

        <div class="home-top">
          <a class="home-logo" routerLink="/" aria-label="Accueil TABAXI">
            <img src="logo-tabaxi-transparent.png" alt="Mouvement TABAXI" />
          </a>
          <nav aria-label="Navigation principale">
            <a routerLink="/" fragment="apropos">Le mouvement</a>
            <a routerLink="/" fragment="comment-adherer">Comment adhérer</a>
            <a routerLink="/" fragment="questions">Questions</a>
          </nav>
          <div class="home-top-actions">
            <a class="btn btn-outline-dark" routerLink="/connexion">Se connecter</a>
            <a class="btn btn-gold" routerLink="/adherer">Adhérer</a>
          </div>
        </div>

        <div class="home-hero-copy">
          <h1><span class="sr-only">Mouvement TABAXI : </span>La voix de nos <em>territoires.</em></h1>
          <p class="home-lead">
            Le Mouvement TABAXI est un mouvement citoyen du Sénégal : il rassemble des citoyens
            engagés pour des communautés plus fortes et plus solidaires. Demandez à nous rejoindre :
            le bureau vous répond par courriel.
          </p>
          <div class="home-hero-actions">
            <a class="btn btn-green" routerLink="/adherer">Demander à adhérer</a>
            <app-whatsapp-link variant="outline" />
          </div>
        </div>
      </header>

      <section class="home-values" aria-label="Les valeurs du mouvement">
        <ul>
          <li>Engagement</li>
          <li>Solidarité</li>
          <li>Développement</li>
          <li>Participation</li>
        </ul>
      </section>

      <div class="home-why-wrap">
        <section class="home-why" id="apropos" aria-labelledby="why-title">
          <div>
            <h2 id="why-title">Les décisions prennent racine dans les territoires.</h2>
            <p>
              Le mouvement relie les citoyens, les coordonnateurs et le bureau exécutif sans effacer
              les réalités locales.
            </p>
            <p>
              Chaque territoire garde une voix claire, des responsables identifiés et un suivi
              concret.
            </p>
            <a class="home-link" routerLink="/" fragment="comment-adherer">Comment adhérer →</a>
          </div>
          <div class="home-frame-box">
            <div
              class="home-frame"
              role="img"
              aria-label="Citoyens réunis face à Dakar et aux territoires du Sénégal"
            ></div>
          </div>
        </section>
      </div>

      <section class="home-steps" id="comment-adherer" aria-labelledby="steps-title">
        <div class="home-steps-in">
          <div>
            <h2 id="steps-title">Comment rejoindre le Mouvement TABAXI, en trois étapes.</h2>
            <ol>
              <li>
                <h3>Déposez votre demande</h3>
                <p>
                  Remplissez le formulaire d’adhésion : identité, courriel, localité souhaitée,
                  profession et motivation. Comptez environ trois minutes.
                </p>
              </li>
              <li>
                <h3>Le bureau examine votre demande</h3>
                <p>Le bureau de TABAXI étudie chaque demande. Vous recevez sa réponse par courriel.</p>
              </li>
              <li>
                <h3>Finalisez votre adhésion</h3>
                <p>
                  Si votre demande est acceptée, un lien personnel vous permet de compléter votre
                  profil et d’accéder à votre espace membre, avec votre carte de membre.
                </p>
              </li>
            </ol>
            <a class="btn btn-green" routerLink="/adherer">Faire une demande d’adhésion</a>
          </div>
          <figure class="home-card">
            <img
              src="modele-carte.webp"
              width="1080"
              height="720"
              loading="lazy"
              decoding="async"
              alt="Modèle de la carte de membre TABAXI"
            />
            <figcaption>Votre carte de membre, dans votre espace.</figcaption>
          </figure>
        </div>
      </section>

      <section class="home-faq" id="questions" aria-labelledby="faq-title">
        <h2 id="faq-title">Questions fréquentes</h2>
        <div>
          <article>
            <h3>Qu’est-ce que le Mouvement TABAXI ?</h3>
            <p>
              Un mouvement citoyen qui rassemble des citoyens engagés pour des communautés plus
              fortes, plus solidaires et mieux organisées, dans les territoires du Sénégal.
            </p>
          </article>
          <article>
            <h3>Combien de temps faut-il pour déposer une demande ?</h3>
            <p>Environ trois minutes. Tous les champs du formulaire sont obligatoires.</p>
          </article>
          <article>
            <h3>Faut-il fournir une pièce d’identité ?</h3>
            <p>Non. La demande d’adhésion ne réclame ni pièce d’identité ni carte d’électeur.</p>
          </article>
          <article>
            <h3>Que trouve-t-on dans l’espace membre ?</h3>
            <p>
              Votre profil, votre carte de membre, les programmes de votre territoire et
              l’inscription à leurs activités.
            </p>
          </article>
          <article>
            <h3>Qui peut voir mes informations ?</h3>
            <p>
              Les fondateurs et les coordonnateurs habilités, dans la limite de leur territoire. Le
              détail est dans la
              <a routerLink="/confidentialite">politique de confidentialité</a>.
            </p>
          </article>
          <article>
            <h3>Comment contacter le mouvement ?</h3>
            <p>
              Par courriel, à
              <a href="mailto:tabaxi.senegal@gmail.com">tabaxi.senegal&#64;gmail.com</a>.
            </p>
          </article>
        </div>
      </section>

      <section class="home-cta" aria-labelledby="cta-title">
        <div class="home-cta-in">
          <h2 id="cta-title">Rejoignez le mouvement.</h2>
          @if (community.whatsapp()) {
            <p>
              Déposez votre demande en quelques minutes, puis retrouvez les autres membres dans le
              groupe WhatsApp.
            </p>
          } @else {
            <p>Déposez votre demande en quelques minutes. Le bureau vous répondra par courriel.</p>
          }
          <div class="home-cta-actions">
            <a class="btn btn-gold" routerLink="/adherer">Commencer ma demande</a>
            <app-whatsapp-link variant="outline-light" />
          </div>
        </div>
      </section>

      <footer class="home-footer">
        <img
          src="logo-tabaxi-sidebar.png"
          alt="Mouvement TABAXI"
          loading="lazy"
          decoding="async"
        />
        <p>
          Mouvement citoyen pour des communautés plus fortes, plus solidaires et mieux organisées.
        </p>
        <nav aria-label="Pied de page">
          <a routerLink="/confidentialite">Confidentialité</a>
          <a href="mailto:tabaxi.senegal@gmail.com">tabaxi.senegal&#64;gmail.com</a>
          <a routerLink="/connexion">Se connecter</a>
        </nav>
        <small>© 2026 Mouvement TABAXI</small>
      </footer>
    </main>
  `,
})
export class PublicPage {
  protected readonly community = inject(CommunityService);
}
