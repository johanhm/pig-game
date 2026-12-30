import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { GameProvider } from "./game/GameProvider";
import { STORAGE_KEY } from "./game/storage";

function renderApp() {
  return render(
    <GameProvider>
      <App />
    </GameProvider>,
  );
}

describe("App", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("starts a new 3D game after choosing Johan", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Johan/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: /^Oandliga Overworlden$/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Res till Solglantan/i })).toBeInTheDocument();
  });

  it("starts a new 3D game after choosing Hamna", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Hamna/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: /^Oandliga Overworlden$/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^Hamna$/i })).toBeInTheDocument();
  });

  it("starts a new 3D game after choosing Ture Rex", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Ture Rex/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: /^Oandliga Overworlden$/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /^Ture Rex i /i })).toBeInTheDocument();
  });

  it("lets Henny travel to Solglantan and talk to Marta in fallback mode", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Henny/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Res till Solglantan/i }));
    await user.click(screen.getByRole("button", { name: /Prata med Marta/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: /^Solglantan i 3D$/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Marta/i)).toBeInTheDocument();
  });

  it("shows follow-up dialogue choices after talking to an npc", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Johan/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Res till Solglantan/i }));
    await user.click(screen.getByRole("button", { name: /Prata med Marta/i }));
    await user.click(screen.getByRole("button", { name: /Fraga om noffet/i }));

    expect(screen.getAllByAltText(/portratt/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Sten tar ljud rakare an folk tror/i)).toBeInTheDocument();
    expect(screen.getByText(/Hur saker ar du pa att noffet kom fran kallaren/i)).toBeInTheDocument();
  });

  it("lets the player travel directly to every farm from the overworld", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Jennie/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Res till Kvallsviken/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: /^Kvallsviken i 3D$/i }),
    ).toBeInTheDocument();
  });

  it("lets the player enter Tulpanfarmen from the overworld", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Johan/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Besok Tulpanfarmen/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: /^Tulpanfarmen$/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/tulpanfaltet/i)).toBeInTheDocument();
  });

  it("lets the player return to the overworld through a farm gate in fallback mode", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Henny/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Res till Solglantan/i }));
    await user.click(screen.getByRole("button", { name: /Ga genom grinden/i }));

    expect(
      screen.getByRole("heading", { level: 3, name: /^Oandliga Overworlden$/i }),
    ).toBeInTheDocument();
  });

  it("lets the player do something cozy in Tulpanfarmen", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Johan/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Besok Tulpanfarmen/i }));
    await user.click(screen.getByRole("button", { name: /Kasta ett mynt i fontanen/i }));

    expect(screen.getByText(/Vattnet glittrar, tulpanerna speglar sig/i)).toBeInTheDocument();
    expect(screen.getByText(/Det dar var faktiskt ganska mysigt/i)).toBeInTheDocument();
  });

  it("lets the player talk to Sommarskuggan in Tulpanfarmen", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Johan/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Besok Tulpanfarmen/i }));
    await user.click(screen.getByRole("button", { name: /Prata med Sommarskuggan/i }));

    expect(screen.getByText(/sa stor att den nastan nar manen/i)).toBeInTheDocument();
    expect(screen.getByText(/Den kan inte prata tillbaka/i)).toBeInTheDocument();
    expect(screen.getByText(/skuggsus och ett torrt prassel/i)).toBeInTheDocument();
  });

  it("shows a jump button for every playable character and lets one of them jump in fallback mode", async () => {
    for (const characterName of ["Johan", "Jennie", "Hamna", "Henny"]) {
      window.localStorage.clear();
      const user = userEvent.setup();
      const view = renderApp();

      await user.click(screen.getByRole("button", { name: new RegExp(characterName, "i") }));
      await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));

      expect(screen.getByRole("button", { name: /^Hoppa$/i })).toBeInTheDocument();

      if (characterName === "Johan") {
        await user.click(screen.getByRole("button", { name: /^Hoppa$/i }));
        expect(screen.getByText(/Johan tar ett hopp i fallback-laget/i)).toBeInTheDocument();
      }

      view.unmount();
    }
  });

  it("requires the magnifier before muddy tracks can be analyzed", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Johan/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Res till Solglantan/i }));
    await user.click(screen.getByRole("button", { name: /Granska de leriga klovsparen/i }));

    expect(screen.getByText(/utan forstoringsglaset/i)).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: /Forstoringsglas: av/i })[0]);
    await user.click(screen.getByRole("button", { name: /Granska de leriga klovsparen/i }));

    expect(screen.getAllByRole("button", { name: /Forstoringsglas: pa/i }).length).toBeGreaterThan(0);
    expect(screen.getByText(/Du granskar leriga klovspar i narbild/i)).toBeInTheDocument();
    expect(
      screen.getByText(/svanger bort fran roda lagarden och fortsatter ned mot appelkallaren/i),
    ).toBeInTheDocument();
  });

  it("lets the player jump into the Volvo and shows driving instructions", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Johan/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Res till Solglantan/i }));
    await user.click(screen.getByRole("button", { name: /Hoppa in i Volvon/i }));

    expect(screen.getByText(/svensk rallydisciplin/i)).toBeInTheDocument();
    expect(screen.getByText(/Shift drar handbromsen/i)).toBeInTheDocument();
    expect(screen.getByText(/H tutar/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Dra handbromsen/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tuta/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Hoppa ur Volvon/i })).toBeInTheDocument();
  });

  it("can clear all three farms in order and reach the finale", async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole("button", { name: /Jennie/i }));
    await user.click(screen.getByRole("button", { name: /Borja 3D-resan/i }));
    await user.click(screen.getByRole("button", { name: /Res till Solglantan/i }));

    await user.click(screen.getByRole("button", { name: /Undersok roda lagarden/i }));
    expect(
      screen.getByRole("heading", { level: 3, name: /^Dasspanik$/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Ryck upp dassdorren/i }));
    expect(
      screen.getByRole("heading", { level: 3, name: /^Solglantan i 3D$/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Ga till appelkallaren/i }));
    expect(await screen.findByRole("button", { name: /Till overworlden/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Till overworlden/i }));
    await user.click(screen.getByRole("button", { name: /Res till Kvallsviken/i }));
    expect(
      screen.getByRole("heading", { level: 3, name: /^Kvallsviken i 3D$/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Ga till bathallen/i }));
    expect(await screen.findByRole("button", { name: /Till overworlden/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Till overworlden/i }));
    await user.click(screen.getByRole("button", { name: /Res till Granbacka/i }));
    expect(
      screen.getByRole("heading", { level: 3, name: /^Granbacka i 3D$/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Ga till bastulagarden/i }));
    expect(await screen.findByRole("button", { name: /Till slutet/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Till slutet/i }));
    expect(await screen.findByRole("heading", { name: /Onki ar hemma igen/i })).toBeInTheDocument();
    expect(screen.getByText(/3D-gardar klara: 3/i)).toBeInTheDocument();
  });

  it("restores a saved 3D farm session from localStorage on load", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        selectedCharacterId: "jennie",
        unlockedCaseIds: ["solglantan", "kvallsviken"],
        solvedCaseIds: ["solglantan"],
        cluesByCase: { kvallsviken: ["kva-sill"] },
        talkedToByCase: { kvallsviken: ["berta"] },
        discoveredInteractablesByScene: { "kvallsviken-farm": ["kva-npc-berta"] },
        playerPositionsByScene: {
          "kvallsviken-farm": { x: -8, y: 0, z: 4 },
        },
        seenCutsceneIds: ["solglantan-onki-reveal"],
        checkpoint: {
          screen: "farm",
          currentCaseId: "kvallsviken",
          activeSceneId: "kvallsviken-farm",
        },
        stats: {
          wrongGuesses: 1,
          toiletTrips: 1,
        },
        audioEnabled: true,
        magnifierEnabled: false,
      }),
    );

    renderApp();

    expect(
      screen.getByRole("heading", { level: 3, name: /^Kvallsviken i 3D$/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Fel val: 1/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Berta/i).length).toBeGreaterThan(0);
  });
});
