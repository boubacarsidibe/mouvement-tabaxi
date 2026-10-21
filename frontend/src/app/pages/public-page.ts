import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PublicHeader } from '../shared/public-header';
import { WhatsappLink } from '../shared/whatsapp-link';

@Component({
  selector: 'app-public-page',
  imports: [PublicHeader, RouterLink, WhatsappLink],
  template: `
    <main class="public-canvas">
      <section class="public-frame home-frame">
        <app-public-header />

        <div class="public-hero">
          <img
            class="public-hero-art"
            src="hero-tabaxi.jpg"
            srcset="hero-tabaxi-900.webp 900w, hero-tabaxi-1800.webp 1800w"
            sizes="100vw"
            width="1800"
            height="675"
            fetchpriority="high"
            decoding="async"
            alt="Citoyens réunis face à Dakar et aux territoires du Sénégal"
          />
          <div class="public-hero-copy">
            <h1>
              <span class="hero-kicker">Mouvement TABAXI</span> La voix de nos<br />territoires.
            </h1>
            <p class="public-lead">
              Le Mouvement TABAXI est un mouvement citoyen du Sénégal : il rassemble des citoyens
              engagés pour des communautés plus fortes, plus solidaires et un avenir meilleur dans
              tous nos territoires.
            </p>
          </div>
        </div>
      </section>

      <div class="public-whatsapp">
        <app-whatsapp-link variant="card" />
      </div>

      <section class="public-actions" id="actions">
        <p class="overline"><span></span>Le mouvement en action</p>
        <div>
          <h2>Des initiatives suivies,<br />territoire par territoire.</h2>
          <p>
            Les membres découvrent les activités proches de chez eux. Les coordonnateurs organisent
            les programmes et gardent une trace claire de ce qui a été accompli.
          </p>
          <a class="btn btn-green" routerLink="/" fragment="programmes"
            >Découvrir les programmes <span>→</span></a
          >
        </div>
      </section>

      <section class="public-story" id="apropos">
        <div class="story-copy">
          <p class="overline"><span></span>Pourquoi TABAXI</p>
          <h2>Les décisions prennent racine dans les territoires.</h2>
          <p>
            Le mouvement relie les citoyens, les coordonnateurs et le bureau exécutif sans effacer
            les réalités locales. Chaque territoire garde une voix claire, des responsables
            identifiés et un suivi concret.
          </p>
        </div>
      </section>

      <section class="public-programs" id="programmes">
        <header>
          <div>
            <p class="overline"><span></span>Programmes</p>
            <h2>Des actions proches, des résultats visibles.</h2>
          </div>
          <p>
            Chaque programme répond à un besoin exprimé localement et rassemble les membres autour
            d’activités simples à suivre. Une fois membre, vous retrouvez dans votre espace les
            programmes de votre territoire et vous vous inscrivez à leurs activités.
          </p>
        </header>
      </section>

      <section class="public-steps" id="comment-adherer" aria-labelledby="steps-title">
        <header>
          <p class="overline"><span></span>Adhérer</p>
          <h2 id="steps-title">Comment rejoindre le Mouvement TABAXI</h2>
          <p>L’adhésion se fait en ligne, en trois étapes.</p>
        </header>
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
              Si votre demande est acceptée, un lien personnel vous permet de compléter votre profil
              et d’accéder à votre espace membre, avec votre carte de membre.
            </p>
          </li>
        </ol>
        <a class="btn btn-green" routerLink="/adherer"
          >Faire une demande d’adhésion <span>→</span></a
        >
      </section>

      <section class="public-faq" id="questions" aria-labelledby="faq-title">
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

      <section class="public-join-cta">
        <div>
          <p class="overline light"><span></span>Prendre part</p>
          <h2>Une place existe pour votre énergie.</h2>
          <p>Déposez votre demande en quelques minutes. Le bureau vous répondra par courriel.</p>
        </div>
        <a class="btn btn-gold" routerLink="/adherer">Commencer ma demande</a>
      </section>

      <footer class="public-footer">
        <img
          src="logo-tabaxi-transparent.png"
          alt="Mouvement TABAXI"
          loading="lazy"
          decoding="async"
        />
        <p>
          Mouvement citoyen pour des communautés plus fortes, plus solidaires et mieux organisées.
        </p>
        <nav>
          <a routerLink="/confidentialite">Confidentialité</a
          ><a href="mailto:tabaxi.senegal@gmail.com">tabaxi.senegal&#64;gmail.com</a
          ><a routerLink="/connexion">Se connecter</a>
        </nav>
        <small>© 2026 Mouvement TABAXI</small>
      </footer>
    </main>
  `,
})
export class PublicPage {}
